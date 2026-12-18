import { NextResponse, type NextRequest } from "next/server";
import { computeDealTotalKobo, createDealSchema } from "@/lib/deals/schemas";
import { getAppBaseUrl } from "@/lib/env";
import { appendEvent } from "@/lib/ledger/service";
import { generatePublicToken } from "@/lib/security/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSellerApi } from "@/lib/supabase/require-seller";

export async function GET() {
  const auth = await requireSellerApi();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("deals")
    .select("*")
    .eq("seller_id", auth.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deals: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await requireSellerApi();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createDealSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const input = parsed.data;
  let totalKobo: number;
  try {
    totalKobo = computeDealTotalKobo(input.items, input.delivery_fee_kobo);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid deal total." },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const publicToken = generatePublicToken();

  // Ensure seller profile row exists even if user pre-dated the auth trigger.
  await admin
    .from("profiles")
    .upsert({ id: auth.user.id }, { onConflict: "id", ignoreDuplicates: true });

  const { data: deal, error: insertError } = await admin
    .from("deals")
    .insert({
      seller_id: auth.user.id,
      public_token: publicToken,
      buyer_name: input.buyer_name,
      status: "DEAL_CREATED",
      items: input.items,
      delivery_fee_kobo: input.delivery_fee_kobo,
      total_kobo: totalKobo,
      delivery_location: input.delivery_location ?? null,
      notes: input.notes ?? null,
    })
    .select("*")
    .single();

  if (insertError || !deal) {
    return NextResponse.json(
      { error: insertError?.message ?? "Could not create deal." },
      { status: 500 },
    );
  }

  try {
    await appendEvent(deal.id, "DEAL_CREATED", "seller", {
      buyer_name: deal.buyer_name,
      item_count: deal.items.length,
      delivery_fee_kobo: deal.delivery_fee_kobo,
      total_kobo: deal.total_kobo,
      delivery_location: deal.delivery_location,
    });
  } catch (err) {
    // Roll back deal row so no orphan exists without a genesis event.
    await admin.from("deals").delete().eq("id", deal.id);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Deal creation rolled back: ${err.message}`
            : "Could not initialize event ledger.",
      },
      { status: 500 },
    );
  }

  const origin = request.nextUrl.origin || getAppBaseUrl();
  return NextResponse.json(
    {
      deal,
      shareUrl: `${origin}/d/${deal.public_token}`,
    },
    { status: 201 },
  );
}
