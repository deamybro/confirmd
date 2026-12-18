import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { extractScreenshotFields } from "@/lib/ai/screenshot-extractor";
import { isSupabaseConfigured } from "@/lib/env";
import { InvalidTransitionError } from "@/lib/ledger";
import { appendEvent } from "@/lib/ledger/service";
import {
  MAX_SCREENSHOT_BYTES,
  detectImageTypeFromBytes,
  scanImageMetadataFlags,
  sha256BytesHex,
} from "@/lib/security/image";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { isValidPublicTokenFormat } from "@/lib/security/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/types/database";

type RouteContext = {
  params: Promise<{ token: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const ip = getClientIp(request);
  const rl = checkRateLimit({
    key: `pub-screenshot:${ip}`,
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many uploads. Please wait a minute and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured yet." },
      { status: 503 },
    );
  }

  const { token } = await context.params;
  if (!isValidPublicTokenFormat(token)) {
    return NextResponse.json({ error: "Invalid deal link." }, { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  const { data: deal } = await admin
    .from("deals")
    .select("id, status")
    .eq("public_token", token)
    .maybeSingle();

  if (!deal) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  if (
    deal.status === "DEAL_CREATED" ||
    deal.status === "PAYMENT_VERIFIED" ||
    deal.status === "DISPATCHED" ||
    deal.status === "DELIVERED"
  ) {
    return NextResponse.json(
      {
        error:
          deal.status === "DEAL_CREATED"
            ? "Confirm the deal terms first before uploading a screenshot."
            : "This deal is no longer accepting new payment screenshots.",
      },
      { status: 409 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart form upload." },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Attach a screenshot image file." },
      { status: 400 },
    );
  }

  if (file.size <= 0) {
    return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
  }

  if (file.size > MAX_SCREENSHOT_BYTES) {
    return NextResponse.json(
      { error: "Screenshot must be 5 MB or smaller." },
      { status: 413 },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detectImageTypeFromBytes(bytes);
  if (!detected) {
    return NextResponse.json(
      { error: "Only valid JPEG, PNG, or WebP screenshots are accepted." },
      { status: 415 },
    );
  }

  const fileHash = sha256BytesHex(bytes);
  const exifFlags = scanImageMetadataFlags(bytes);
  const storagePath = `${deal.id}/${randomUUID()}.${detected.ext}`;

  const { error: uploadError } = await admin.storage
    .from("payment-screenshots")
    .upload(storagePath, bytes, {
      contentType: detected.mime,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      { error: "Could not store screenshot. Try again." },
      { status: 500 },
    );
  }

  // Extract visible fields with AI vision (never fails upload if AI is unavailable).
  const aiResult = await extractScreenshotFields({
    bytes,
    mimeType: detected.mime,
  });

  const extractedPayload: Record<string, Json | undefined> = aiResult.ok
    ? {
        ...aiResult.extraction,
        _meta: {
          ai_status: "ok",
          provider: aiResult.provider,
          exif_flags: exifFlags,
        },
      }
    : {
        bank_app: null,
        amount: null,
        currency: null,
        sender_name: null,
        recipient_name: null,
        reference_or_session_id: null,
        timestamp: null,
        status_text: null,
        visual_anomalies: [],
        _meta: {
          ai_status: "fallback_manual",
          exif_flags: exifFlags,
        },
      };

  const { data: screenshotRow, error: dbError } = await admin
    .from("screenshots")
    .insert({
      deal_id: deal.id,
      storage_path: storagePath,
      file_sha256: fileHash,
      extracted: extractedPayload,
    })
    .select("id, created_at")
    .single();

  if (dbError || !screenshotRow) {
    await admin.storage.from("payment-screenshots").remove([storagePath]);
    return NextResponse.json(
      { error: "Could not save screenshot metadata." },
      { status: 500 },
    );
  }

  try {
    await appendEvent(
      deal.id,
      "PAYMENT_REPORTED",
      "buyer",
      {
        screenshot_id: screenshotRow.id,
        ai_extracted: aiResult.ok,
      },
      storagePath,
      { evidenceHash: fileHash },
    );
  } catch (err) {
    if (err instanceof InvalidTransitionError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      { error: "Screenshot uploaded, but timeline update failed." },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      status: "PAYMENT_REPORTED",
      screenshotId: screenshotRow.id,
      aiExtracted: aiResult.ok,
      message: aiResult.ok
        ? "Screenshot uploaded. Your seller can now match it against their bank alert."
        : "Screenshot uploaded. Automatic reading was unavailable — your seller can review it and enter details manually if needed.",
    },
    { status: 201 },
  );
}
