import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Lock } from "lucide-react";
import { ConfirmdLogo } from "@/components/brand-logo";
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
        <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-5 text-sm text-amber-100">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-300" aria-hidden="true" />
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
    <main className="mx-auto min-h-dvh w-full max-w-2xl px-3.5 py-5 sm:px-6 sm:py-10">
      <div className="no-print mb-4 flex items-center justify-between gap-2">
        <ConfirmdLogo
          dark
          size="sm"
          sublabel="Official verification receipt"
          hideSublabelOnMobile
        />
        <PrintReceiptButton />
      </div>

      <article className="print-sheet card-elevated overflow-hidden rounded-2xl sm:rounded-3xl">
        <header className="hero-obsidian px-4 py-6 text-white sm:px-8 sm:py-7">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="glass-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#9FFBD7]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#34F5B0]" aria-hidden="true" />
                Verified Payment Receipt
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">
                {profile?.business_name || "Confirmd Seller"}
              </h1>
              <p className="mt-1 text-xs text-slate-300/80 tabular-nums">
                Issued {formatShortDateTime(receipt.created_at)}
              </p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#10E59B]/18 text-[#34F5B0] ring-1 ring-[#10E59B]/35">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-t border-white/12 pt-5">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-300/75">
                Total verified
              </p>
              <p className="mt-0.5 break-words text-[clamp(1.75rem,7vw,2.5rem)] font-extrabold leading-none tracking-tight text-white tabular-nums">
                {formatNaira(deal.total_kobo)}
              </p>
            </div>
            <ChainBadge check={chainCheck} />
          </div>
        </header>

        <div className="p-4 sm:p-8">
          <dl className="print-light grid grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-[#121e33]/75 p-3.5 text-xs sm:grid-cols-2 sm:p-4">
            <div>
              <dt className="font-medium text-[var(--text-muted)]">Buyer</dt>
              <dd className="mt-0.5 font-semibold text-white print:text-slate-900">
                {deal.buyer_name || "Customer"}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[var(--text-muted)]">Delivery</dt>
              <dd className="mt-0.5 font-semibold text-white print:text-slate-900">
                {deal.delivery_location || "—"}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[var(--text-muted)]">Receipt ID</dt>
              <dd className="mt-0.5 font-mono text-[11px] font-medium text-slate-200 print:text-slate-800">
                {receipt.public_token.slice(0, 12)}…
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[var(--text-muted)]">Events logged</dt>
              <dd className="mt-0.5 font-semibold text-white print:text-slate-900 tabular-nums">
                {events?.length ?? 0} sealed records
              </dd>
            </div>
          </dl>

          <div className="print-light mt-5 divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-[#121e33]/75">
            {deal.items.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white print:text-slate-900">
                    {item.name}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums">
                    {item.qty} × {formatNaira(item.unit_price_kobo)}
                  </p>
                </div>
                <p className="shrink-0 font-semibold text-slate-100 print:text-slate-950 tabular-nums">
                  {formatNaira(item.qty * item.unit_price_kobo)}
                </p>
              </div>
            ))}
            <div className="print-light flex items-center justify-between bg-[#0f1a2d]/90 px-4 py-2.5 text-xs text-[var(--text-muted)]">
              <span>Delivery fee</span>
              <span className="font-medium text-slate-200 print:text-slate-700 tabular-nums">
                {formatNaira(deal.delivery_fee_kobo)}
              </span>
            </div>
            <div className="print-light flex items-center justify-between bg-[#152542] px-4 py-3.5 text-base font-bold text-white print:text-slate-950">
              <span>Total verified</span>
              <span className="text-[#34F5B0] print:text-slate-950 tabular-nums">
                {formatNaira(deal.total_kobo)}
              </span>
            </div>
          </div>

          <div className="my-5 border-t border-dashed border-white/15 print:border-slate-300" />

          {latestHash ? (
            <div className="rounded-2xl border border-white/10 bg-[#050912] px-4 py-3.5 text-slate-100">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#34F5B0]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Ledger Chain Head · SHA-256
              </div>
              <p className="mt-1.5 break-all font-mono text-[11px] leading-relaxed text-slate-300">
                {latestHash}
              </p>
            </div>
          ) : null}

          <p className="mt-5 text-[11px] leading-relaxed text-[var(--text-muted)]">
            {VERIFICATION_DISCLAIMER}
          </p>
        </div>
      </article>
    </main>
  );
}
