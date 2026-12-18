import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import { ChainBadge } from "@/components/chain-badge";
import { formatNaira, formatShortDateTime } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/env";
import { verifyEventChain } from "@/lib/ledger";
import { isValidPublicTokenFormat } from "@/lib/security/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { VERIFICATION_DISCLAIMER } from "@/lib/verification/schemas";
import { PrintReceiptButton } from "./print-button";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ token: string }>;
};

export default async function ReceiptPage({ params }: PageProps) {
  const { token } = await params;

  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Service not configured
          </div>
        </div>
      </main>
    );
  }

  if (!isValidPublicTokenFormat(token)) {
    notFound();
  }

  const admin = createSupabaseAdminClient();
  const { data: receipt } = await admin
    .from("receipts")
    .select("id, deal_id, public_token, created_at")
    .eq("public_token", token)
    .maybeSingle();

  if (!receipt) {
    notFound();
  }

  const [{ data: deal }, { data: events }] = await Promise.all([
    admin
      .from("deals")
      .select(
        "id, seller_id, buyer_name, status, items, delivery_fee_kobo, total_kobo, delivery_location, notes, created_at",
      )
      .eq("id", receipt.deal_id)
      .maybeSingle(),
    admin
      .from("deal_events")
      .select(
        "seq, type, actor, payload, prev_hash, hash, evidence_hash, created_at",
      )
      .eq("deal_id", receipt.deal_id)
      .order("seq", { ascending: true }),
  ]);

  if (!deal) {
    notFound();
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("business_name")
    .eq("id", deal.seller_id)
    .maybeSingle();

  const chainCheck = verifyEventChain(events ?? []);
  const latestHash = events?.[events.length - 1]?.hash ?? null;

  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg px-4 py-6">
      <div className="no-print mb-4 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          Confirmd Receipt
        </div>
        <PrintReceiptButton />
      </div>

      <article className="print-sheet rounded-2xl border border-[var(--border)] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              Verified Payment Receipt
            </p>
            <h1 className="mt-1 text-xl font-semibold text-slate-950">
              {profile?.business_name || "Confirmd Seller"}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
              Issued {formatShortDateTime(receipt.created_at)}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100 text-green-700">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
        </header>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="text-[var(--text-muted)]">Buyer</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {deal.buyer_name || "Customer"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Delivery</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {deal.delivery_location || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Receipt ID</dt>
            <dd className="mt-0.5 font-mono text-[11px] text-slate-800">
              {receipt.public_token.slice(0, 12)}…
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Ledger check</dt>
            <dd className="mt-0.5">
              <ChainBadge check={chainCheck} />
            </dd>
          </div>
        </dl>

        <div className="mt-5 overflow-hidden divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
          {deal.items.map((item, idx) => (
            <div
              key={`${item.name}-${idx}`}
              className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
            >
              <div>
                <p className="font-medium text-slate-900">{item.name}</p>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {item.qty} × {formatNaira(item.unit_price_kobo)}
                </p>
              </div>
              <p className="font-medium text-slate-900 tabular-nums">
                {formatNaira(item.qty * item.unit_price_kobo)}
              </p>
            </div>
          ))}
          <div className="flex items-center justify-between px-3 py-2 text-xs text-[var(--text-muted)]">
            <span>Delivery fee</span>
            <span className="tabular-nums">
              {formatNaira(deal.delivery_fee_kobo)}
            </span>
          </div>
          <div className="flex items-center justify-between bg-slate-50 px-3 py-3 text-base font-semibold text-slate-950">
            <span>Total verified</span>
            <span className="tabular-nums">{formatNaira(deal.total_kobo)}</span>
          </div>
        </div>

        {latestHash ? (
          <div className="mt-4 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600">
            <p className="font-medium text-slate-800">Chain head SHA-256</p>
            <p className="mt-0.5 break-all font-mono">{latestHash}</p>
          </div>
        ) : null}

        <p className="mt-5 border-t border-[var(--border)] pt-3 text-[11px] leading-relaxed text-slate-500">
          {VERIFICATION_DISCLAIMER}
        </p>
      </article>
    </main>
  );
}
