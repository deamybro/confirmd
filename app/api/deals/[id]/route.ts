import { NextResponse, type NextRequest } from "next/server";
import { verifyEventChain } from "@/lib/ledger";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSellerApi } from "@/lib/supabase/require-seller";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  const auth = await requireSellerApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  const { data: deal, error } = await auth.supabase
    .from("deals")
    .select("*")
    .eq("id", id)
    .eq("seller_id", auth.user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!deal) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }

  const [{ data: events }, { data: screenshots }, { data: receipt }] =
    await Promise.all([
      auth.supabase
        .from("deal_events")
        .select("*")
        .eq("deal_id", deal.id)
        .order("seq", { ascending: true }),
      auth.supabase
        .from("screenshots")
        .select("*")
        .eq("deal_id", deal.id)
        .order("created_at", { ascending: false }),
      auth.supabase
        .from("receipts")
        .select("*")
        .eq("deal_id", deal.id)
        .maybeSingle(),
    ]);

  const admin = createSupabaseAdminClient();
  let screenshotUrl: string | null = null;
  const latestShot = screenshots?.[0];
  if (latestShot) {
    const { data: signed } = await admin.storage
      .from("payment-screenshots")
      .createSignedUrl(latestShot.storage_path, 300);
    screenshotUrl = signed?.signedUrl ?? null;
  }

  const chainCheck = verifyEventChain(events ?? []);

  return NextResponse.json({
    deal,
    events: events ?? [],
    chainCheck,
    latestScreenshot: latestShot ?? null,
    screenshotUrl,
    receipt: receipt ?? null,
  });
}
