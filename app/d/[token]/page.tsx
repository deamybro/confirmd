import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { verifyEventChain } from "@/lib/ledger";
import { isValidPublicTokenFormat } from "@/lib/security/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BuyerDealClient } from "./buyer-deal-client";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ token: string }>;
};

export default async function BuyerDealPage({ params }: PageProps) {
  const { token } = await params;

  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
        <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-5 text-sm text-amber-100">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-300" aria-hidden="true" />
            Service not configured
          </div>
          <p className="mt-1 text-xs text-amber-200/80">
            Configure Supabase environment variables in <code>.env.local</code>{" "}
            to load public deal links.
          </p>
        </div>
      </main>
    );
  }

  if (!isValidPublicTokenFormat(token)) {
    notFound();
  }

  const admin = createSupabaseAdminClient();
  const { data: deal } = await admin
    .from("deals")
    .select(
      "id, seller_id, buyer_name, status, items, delivery_fee_kobo, total_kobo, delivery_location, notes",
    )
    .eq("public_token", token)
    .maybeSingle();

  if (!deal) {
    notFound();
  }

  const [{ data: profile }, { data: events }, { data: receipt }] =
    await Promise.all([
      admin
        .from("profiles")
        .select("business_name")
        .eq("id", deal.seller_id)
        .maybeSingle(),
      admin
        .from("deal_events")
        .select(
          "seq, type, actor, payload, prev_hash, hash, evidence_hash, created_at",
        )
        .eq("deal_id", deal.id)
        .order("seq", { ascending: true }),
      admin
        .from("receipts")
        .select("public_token")
        .eq("deal_id", deal.id)
        .maybeSingle(),
    ]);

  const chainCheck = verifyEventChain(events ?? []);

  return (
    <BuyerDealClient
      token={token}
      sellerName={profile?.business_name || "Confirmd Seller"}
      initialDeal={{
        buyer_name: deal.buyer_name,
        status: deal.status,
        items: deal.items,
        delivery_fee_kobo: deal.delivery_fee_kobo,
        total_kobo: deal.total_kobo,
        delivery_location: deal.delivery_location,
        notes: deal.notes,
      }}
      initialEvents={(events ?? []).map((event) => ({
        seq: event.seq,
        type: event.type,
        actor: event.actor,
        created_at: event.created_at,
      }))}
      initialChainCheck={chainCheck}
      initialReceiptToken={receipt?.public_token ?? null}
    />
  );
}
