"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ChevronRight,
  MapPin,
  MessageCircle,
  Plus,
  ReceiptText,
  TrendingUp,
} from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import {
  ACTIVE_STATUSES,
  COMPLETED_STATUSES,
  UNPAID_STATUSES,
} from "@/lib/deals/schemas";
import {
  buildWhatsAppReminderUrl,
  formatNairaCompact,
  formatShortDateTime,
} from "@/lib/format";
import type { DealStatus } from "@/lib/types/database";

type DashboardDeal = {
  id: string;
  public_token: string;
  buyer_name: string;
  status: DealStatus;
  total_kobo: number;
  delivery_location: string | null;
  created_at: string;
};

type TabKey = "active" | "unpaid" | "completed";

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return (parts[0]?.[0] ?? "C").toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
}

function accentStripeClass(status: DealStatus): string {
  switch (status) {
    case "PAYMENT_SUSPICIOUS":
      return "bg-rose-500";
    case "PAYMENT_NOT_FOUND":
    case "PAYMENT_REPORTED":
      return "bg-amber-400";
    case "PAYMENT_VERIFIED":
    case "DELIVERED":
      return "bg-[#10E59B]";
    case "DISPATCHED":
      return "bg-sky-400";
    default:
      return "bg-white/20";
  }
}

export function DashboardClient({
  deals,
  appBaseUrl,
}: {
  deals: DashboardDeal[];
  appBaseUrl: string;
}) {
  const [tab, setTab] = useState<TabKey>("active");

  const activeDeals = deals.filter((d) => ACTIVE_STATUSES.has(d.status));
  const unpaidDeals = deals.filter((d) => UNPAID_STATUSES.has(d.status));
  const completedDeals = deals.filter((d) => COMPLETED_STATUSES.has(d.status));

  const verifiedTotalKobo = deals
    .filter(
      (d) =>
        d.status === "PAYMENT_VERIFIED" ||
        d.status === "DISPATCHED" ||
        d.status === "DELIVERED",
    )
    .reduce((sum, d) => sum + d.total_kobo, 0);

  const unpaidTotalKobo = unpaidDeals.reduce((sum, d) => sum + d.total_kobo, 0);
  const suspiciousCount = deals.filter(
    (d) => d.status === "PAYMENT_SUSPICIOUS",
  ).length;
  const combinedKobo = verifiedTotalKobo + unpaidTotalKobo;
  const verifiedPct =
    combinedKobo > 0 ? Math.round((verifiedTotalKobo / combinedKobo) * 100) : 0;

  const visibleDeals =
    tab === "active"
      ? activeDeals
      : tab === "unpaid"
        ? unpaidDeals
        : completedDeals;

  return (
    <div className="space-y-6">
      <section className="hero-obsidian overflow-hidden rounded-2xl border border-white/10 p-4 text-white sm:rounded-3xl sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#34F5B0]">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              Verified volume
            </div>
            <p className="mt-1.5 break-words text-[clamp(1.75rem,7vw,2.5rem)] font-extrabold leading-none tracking-[-0.03em] text-white tabular-nums">
              {formatNairaCompact(verifiedTotalKobo)}
            </p>
          </div>

          <Link
            href="/new"
            className="btn-primary inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold sm:h-11 sm:rounded-2xl sm:px-4 sm:text-sm"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            New deal
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:mt-6 sm:grid-cols-3 sm:gap-3">
          <div className="col-span-2 min-w-0 rounded-2xl bg-white/6 px-3.5 py-2.5 ring-1 ring-white/10 sm:col-span-1">
            <p className="text-[11px] font-medium text-slate-300/75">Unpaid</p>
            <p className="mt-0.5 break-words text-base font-bold text-amber-300 tabular-nums sm:text-lg">
              {formatNairaCompact(unpaidTotalKobo)}
            </p>
          </div>
          <div className="min-w-0 rounded-2xl bg-white/6 px-3.5 py-2.5 ring-1 ring-white/10">
            <p className="text-[11px] font-medium text-slate-300/75">Active</p>
            <p className="mt-0.5 text-base font-bold text-white tabular-nums sm:text-lg">
              {activeDeals.length}
            </p>
          </div>
          <div className="min-w-0 rounded-2xl bg-white/6 px-3.5 py-2.5 ring-1 ring-white/10">
            <p className="text-[11px] font-medium text-slate-300/75">Flagged</p>
            <p
              className={`mt-0.5 text-base font-bold tabular-nums sm:text-lg ${
                suspiciousCount > 0 ? "text-rose-300" : "text-[#34F5B0]"
              }`}
            >
              {suspiciousCount}
            </p>
          </div>
        </div>

        {combinedKobo > 0 ? (
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-300/80">
              <span>Verified share of deal value</span>
              <span className="tabular-nums">{verifiedPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#34F5B0] transition-all"
                style={{ width: `${verifiedPct}%` }}
              />
            </div>
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Deal status filter"
          className="grid w-full grid-cols-3 rounded-2xl border border-white/10 bg-[#0d1626] p-1 sm:inline-flex sm:w-auto sm:h-11 sm:items-center"
        >
          {(
            [
              { key: "active", label: `Active (${activeDeals.length})` },
              { key: "unpaid", label: `Unpaid (${unpaidDeals.length})` },
              { key: "completed", label: `Done (${completedDeals.length})` },
            ] as const
          ).map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(item.key)}
                className={`h-9 truncate rounded-xl px-2 text-[11px] font-semibold transition-all sm:px-3.5 sm:text-xs ${
                  active
                    ? "bg-[#10E59B] text-[#06131c] shadow-sm"
                    : "text-slate-300 hover:bg-white/6 hover:text-white"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {visibleDeals.length === 0 ? (
        <section className="card-elevated flex flex-col items-center justify-center rounded-3xl px-4 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/6 text-slate-400">
            <ReceiptText className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-bold text-white">
            {tab === "unpaid"
              ? "No unpaid deals right now"
              : tab === "completed"
                ? "No completed deals yet"
                : "No active deals yet"}
          </p>
          <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
            Paste a customer WhatsApp or Instagram chat to generate your first
            shareable deal link.
          </p>
          {tab === "active" ? (
            <Link
              href="/new"
              className="btn-primary mt-5 inline-flex h-11 items-center gap-1.5 rounded-2xl px-5 text-sm font-bold"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create deal
            </Link>
          ) : null}
        </section>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-3.5">
          {visibleDeals.map((deal) => {
            const reminderUrl = buildWhatsAppReminderUrl({
              buyerName: deal.buyer_name,
              totalKobo: deal.total_kobo,
              dealUrl: `${appBaseUrl}/d/${deal.public_token}`,
            });
            return (
              <li
                key={deal.id}
                className="card-elevated card-interactive relative overflow-hidden rounded-2xl"
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 w-1 ${accentStripeClass(deal.status)}`}
                />
                <div className="p-4 pl-5 sm:p-5 sm:pl-6">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#14223a] text-xs font-bold text-[#34F5B0]">
                      {initialsFor(deal.buyer_name)}
                    </div>

                    <Link
                      href={`/deal/${deal.id}`}
                      className="min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-white">
                            {deal.buyer_name || "Customer"}
                          </p>
                          <StatusBadge status={deal.status} />
                        </div>
                        <p className="text-lg font-extrabold tracking-tight text-white tabular-nums">
                          {formatNairaCompact(deal.total_kobo)}
                        </p>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
                        {deal.delivery_location ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-[#34F5B0]/70" aria-hidden="true" />
                            {deal.delivery_location}
                          </span>
                        ) : null}
                        <span className="tabular-nums">
                          {formatShortDateTime(deal.created_at)}
                        </span>
                      </p>
                    </Link>

                    <Link
                      href={`/deal/${deal.id}`}
                      aria-label="Open deal"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-white/8 hover:text-white"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </Link>
                  </div>

                  {tab === "unpaid" ? (
                    <div className="mt-3 sm:pl-[54px]">
                      <a
                        href={reminderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-[#10E59B]/30 bg-[#10E59B]/12 px-3.5 text-xs font-semibold text-[#9FFBD7] transition-colors hover:bg-[#10E59B]/20 sm:w-auto"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Send WhatsApp reminder
                      </a>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
