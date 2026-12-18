import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ensureReceiptForDeal } from "@/lib/deals/receipts";
import { InvalidTransitionError } from "@/lib/ledger";
import { appendEvent } from "@/lib/ledger/service";
import { parseAlert } from "@/lib/parsers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSellerApi } from "@/lib/supabase/require-seller";
import type { Json } from "@/lib/types/database";
import {
  normalizeReference,
  screenshotExtractionSchema,
  verifyPayment,
  type ScreenshotExtraction,
} from "@/lib/verification";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const verifyRequestSchema = z.object({
  alert_text: z.string().trim().max(8000).default(""),
  time_window_hours: z.number().positive().max(168).optional(),
  manual_screenshot: screenshotExtractionSchema.nullable().optional(),
});

function extractExifFlags(rawExtracted: Record<string, Json | undefined>): string[] {
  const meta = rawExtracted._meta;
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return [];
  const flags = (meta as Record<string, Json | undefined>).exif_flags;
  if (!Array.isArray(flags)) return [];
  return flags.filter((item): item is string => typeof item === "string");
}

function parseStoredScreenshot(
  rawExtracted: Record<string, Json | undefined> | undefined,
): ScreenshotExtraction | null {
  if (!rawExtracted) return null;
  const candidate = {
    bank_app: rawExtracted.bank_app ?? null,
    amount: rawExtracted.amount ?? null,
    currency: rawExtracted.currency ?? null,
    sender_name: rawExtracted.sender_name ?? null,
    recipient_name: rawExtracted.recipient_name ?? null,
    reference_or_session_id: rawExtracted.reference_or_session_id ?? null,
    timestamp: rawExtracted.timestamp ?? null,
    status_text: rawExtracted.status_text ?? null,
    visual_anomalies: Array.isArray(rawExtracted.visual_anomalies)
      ? rawExtracted.visual_anomalies
      : [],
  };
  const parsed = screenshotExtractionSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await requireSellerApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { data: deal } = await auth.supabase
    .from("deals")
    .select("*")
    .eq("id", id)
    .eq("seller_id", auth.user.id)
    .maybeSingle();

  if (!deal) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsedInput = verifyRequestSchema.safeParse(body);
  if (!parsedInput.success) {
    return NextResponse.json(
      { error: "Invalid verification request.", details: parsedInput.error.flatten() },
      { status: 400 },
    );
  }

  const { alert_text: alertText, time_window_hours, manual_screenshot } =
    parsedInput.data;

  // Never log raw alert text.
  const parsedAlert = alertText ? parseAlert(alertText) : null;

  const admin = createSupabaseAdminClient();
  const [{ data: screenshots }, { data: sellerAlerts }] = await Promise.all([
    admin
      .from("screenshots")
      .select("*")
      .eq("deal_id", deal.id)
      .order("created_at", { ascending: false })
      .limit(1),
    admin
      .from("alerts")
      .select("id, raw_text, parsed, used_by_deal_id")
      .eq("seller_id", auth.user.id)
      .not("used_by_deal_id", "is", null),
  ]);

  const latestShot = screenshots?.[0];
  const storedShotExtraction = latestShot
    ? parseStoredScreenshot(latestShot.extracted)
    : null;
  const screenshotForMatch = manual_screenshot ?? storedShotExtraction;
  const exifFlags = latestShot ? extractExifFlags(latestShot.extracted) : [];

  // Duplicate detection against alerts already linked to other deals for this seller.
  const usedReferencesByOtherDeals: string[] = [];
  let existingAlertDealId: string | null = null;
  const trimmedAlert = alertText.trim();

  for (const row of sellerAlerts ?? []) {
    if (row.used_by_deal_id === deal.id) continue;
    const rowRef = row.parsed.reference;
    if (typeof rowRef === "string" && rowRef.trim()) {
      const norm = normalizeReference(rowRef);
      if (norm) usedReferencesByOtherDeals.push(norm);
    }
    if (trimmedAlert && row.raw_text.trim() === trimmedAlert && row.used_by_deal_id) {
      existingAlertDealId = row.used_by_deal_id;
    }
  }

  const result = verifyPayment({
    expectedDealTotalKobo: deal.total_kobo,
    alert: parsedAlert,
    screenshot: screenshotForMatch,
    usedReferencesByOtherDeals,
    existingAlertDealId,
    currentDealId: deal.id,
    timeWindowHours: time_window_hours,
    exifFlags,
  });

  // Persist alert text only when seller pasted something (never for empty "not found yet" checks).
  let savedAlertId: string | null = null;
  if (trimmedAlert) {
    const alertParsedJson: Record<string, Json | undefined> = parsedAlert
      ? {
          amount: parsedAlert.amount,
          currency: parsedAlert.currency,
          senderName: parsedAlert.senderName,
          bank: parsedAlert.bank,
          reference: parsedAlert.reference,
          timestamp: parsedAlert.timestamp,
          direction: parsedAlert.direction,
          confidence: parsedAlert.confidence,
          experimental: parsedAlert.experimental,
        }
      : { parse_failed: true };

    const { data: savedAlert } = await admin
      .from("alerts")
      .insert({
        seller_id: auth.user.id,
        raw_text: trimmedAlert,
        parsed: alertParsedJson,
        used_by_deal_id: result.verdict === "VERIFIED" ? deal.id : null,
      })
      .select("id")
      .single();

    savedAlertId = savedAlert?.id ?? null;
  }

  const eventType =
    result.verdict === "VERIFIED"
      ? "PAYMENT_VERIFIED"
      : result.verdict === "NOT_FOUND_YET"
        ? "PAYMENT_NOT_FOUND"
        : "PAYMENT_SUSPICIOUS";

  try {
    await appendEvent(deal.id, eventType, "system", {
      verdict: result.verdict,
      alert_id: savedAlertId,
      alert_parsed: parsedAlert !== null,
      bank: parsedAlert?.bank ?? null,
      amount_kobo: parsedAlert?.amount ?? null,
      reason_codes: result.reasons.map((r) => r.code),
      mismatch_fields: result.reasons
        .filter((r) => r.severity === "mismatch")
        .map((r) => r.field),
      extra_signal_count: result.extraSignals.length,
      verdict_result: result as unknown as Json,
    });
  } catch (err) {
    if (err instanceof InvalidTransitionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Verification ran, but failed updating the timeline." },
      { status: 500 },
    );
  }

  let receiptToken: string | null = null;
  if (result.verdict === "VERIFIED") {
    const receipt = await ensureReceiptForDeal(deal.id);
    receiptToken = receipt.public_token;
  }

  return NextResponse.json({
    result,
    parsedAlert,
    screenshotUsed: screenshotForMatch,
    receiptToken,
    parseNotice:
      trimmedAlert && !parsedAlert
        ? "We couldn't extract an amount and credit/debit direction from that text. Paste the full bank SMS or email body."
        : null,
  });
}
