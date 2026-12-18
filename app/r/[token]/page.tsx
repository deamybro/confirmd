import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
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
    <main className="mx-auto min-h-dvh w-full max-w-xl px-4 py-6 sm:py-10">
      <div className="no-print mb-4 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-sm font-bold tracking-tight text-slate-900">
          <div className="hero-obsidian flex h-8 w-8 items-center justify-center rounded-lg text-emerald-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          Confirmd Receipt
        </div>
        <PrintReceiptButton />
      </div>

      <article className="print-sheet card-elevated overflow-hidden rounded-3xl">
        {/* Official deep-emerald receipt masthead */}
        <header className="hero-obsidian px-6 py-7 text-white sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="glass-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Verified Payment Receipt
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">
                {profile?.business_name || "Confirmd Seller"}
              </h1>
              <p className="mt-1 text-xs text-emerald-100/75 tabular-nums">
                Issued {formatShortDateTime(receipt.created_at)}
              </p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/35">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-t border-white/15 pt-5">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-100/70">
                Total verified
              </p>
              <p className="mt-0.5 text-3xl font-extrabold tracking-tight text-white tabular-nums sm:text-4xl">
                {formatNaira(deal.total_kobo)}
              </p>
            </div>
            <ChainBadge check={chainCheck} variant="dark" />
          </div>
        </header>

        <div className="p-6 sm:p-8">
          {/* Structured 2x2 receipt metadata grid */}
          <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border)] bg-slate-50/70 p-4 text-xs">
            <div>
              <dt className="font-medium text-[var(--text-muted)]">Buyer</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {deal.buyer_name || "Customer"}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[var(--text-muted)]">Delivery</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {deal.delivery_location || "—"}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[var(--text-muted)]">Receipt ID</dt>
              <dd className="mt-0.5 font-mono text-[11px] font-medium text-slate-800">
                {receipt.public_token.slice(0, 12)}…
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[var(--text-muted)]">Events logged</dt>
              <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                {events?.length ?? 0} sealed records
              </dd>
            </div>
          </dl>

          {/* Line items */}
          <div className="mt-5 overflow-hidden divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)]">
            {deal.items.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{item.name}</p>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums">
                    {item.qty} × {formatNaira(item.unit_price_kobo)}
                  </p>
                </div>
                <p className="shrink-0 font-semibold text-slate-950 tabular-nums">
                  {formatNaira(item.qty * item.unit_price_kobo)}
                </p>
              </div>
            ))}
            <div className="flex items-center justify-between bg-slate-50/70 px-4 py-2.5 text-xs text-[var(--text-muted)]">
              <span>Delivery fee</span>
              <span className="font-medium text-slate-700 tabular-nums">
                {formatNaira(deal.delivery_fee_kobo)}
              </span>
            </div>
            <div className="flex items-center justify-between bg-slate-100/90 px-4 py-3.5 text-base font-bold text-slate-950">
              <span>Total verified</span>
              <span className="tabular-nums">{formatNaira(deal.total_kobo)}</span>
            </div>
          </div>

          {/* Perforated tear divider */}
          <div className="my-5 border-t border-dashed border-slate-300" />

          {latestHash ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-950 px-4 py-3.5 text-slate-100">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Ledger Chain Head · SHA-256
              </div>
              <p className="mt-1.5 break-all font-mono text-[11px] leading-relaxed text-slate-300">
                {latestHash}
              </p>
            </div>
          ) : null}

          <p className="mt-5 text-[11px] leading-relaxed text-slate-500">
            {VERIFICATION_DISCLAIMER}
          </p>
        </div>
      </article>
    </main>
  );
}
