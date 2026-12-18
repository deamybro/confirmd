import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { verifyEventChain } from "@/lib/ledger";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { isValidPublicTokenFormat } from "@/lib/security/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type RouteContext = {
  params: Promise<{ token: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const ip = getClientIp(request);
  const rl = checkRateLimit({
    key: `pub-deal-get:${ip}`,
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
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
  const { data: deal, error } = await admin
    .from("deals")
    .select(
      "id, seller_id, buyer_name, status, items, delivery_fee_kobo, total_kobo, delivery_location, notes, created_at",
    )
    .eq("public_token", token)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not load deal." }, { status: 500 });
  }
  if (!deal) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  const [{ data: profile }, { data: events }, { data: receipt }] =
    await Promise.all([
      admin
        .from("profiles")
        .select("business_name, whatsapp_number")
        .eq("id", deal.seller_id)
        .maybeSingle(),
      admin
        .from("deal_events")
        .select("seq, type, actor, payload, prev_hash, hash, evidence_hash, created_at")
        .eq("deal_id", deal.id)
        .order("seq", { ascending: true }),
      admin
        .from("receipts")
        .select("public_token, created_at")
        .eq("deal_id", deal.id)
        .maybeSingle(),
    ]);

  const chainCheck = verifyEventChain(events ?? []);

  return NextResponse.json({
    deal: {
      buyer_name: deal.buyer_name,
      status: deal.status,
      items: deal.items,
      delivery_fee_kobo: deal.delivery_fee_kobo,
      total_kobo: deal.total_kobo,
      delivery_location: deal.delivery_location,
      notes: deal.notes,
      created_at: deal.created_at,
    },
    seller: {
      business_name: profile?.business_name || "Confirmd Seller",
      whatsapp_number: profile?.whatsapp_number ?? null,
    },
    events: (events ?? []).map((event) => ({
      seq: event.seq,
      type: event.type,
      actor: event.actor,
      created_at: event.created_at,
    })),
    chainCheck,
    receipt: receipt ?? null,
  });
}
