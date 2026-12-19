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
      return "bg-emerald-500";
    case "DISPATCHED":
      return "bg-teal-500";
    default:
      return "bg-slate-200";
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
      {/* Dark Emerald Command Hero Card */}
      <section className="hero-obsidian overflow-hidden rounded-3xl p-5 text-white sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#34F5B0]">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              Verified volume
            </div>
            <p className="mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-white tabular-nums sm:text-4xl">
              {formatNairaCompact(verifiedTotalKobo)}
            </p>
          </div>

          <Link
            href="/new"
            className="inline-flex h-11 items-center gap-1.5 rounded-2xl bg-[#10E59B] px-4 text-sm font-bold text-[#0A1222] shadow-md transition-all hover:bg-[#34F5B0] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            New deal
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-2xl bg-white/8 px-3 py-2.5 ring-1 ring-white/12">
            <p className="text-[11px] font-medium text-emerald-100/70">Unpaid</p>
            <p className="mt-0.5 text-base font-bold text-amber-200 tabular-nums sm:text-lg">
              {formatNairaCompact(unpaidTotalKobo)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/8 px-3 py-2.5 ring-1 ring-white/12">
            <p className="text-[11px] font-medium text-emerald-100/70">Active</p>
            <p className="mt-0.5 text-base font-bold text-white tabular-nums sm:text-lg">
              {activeDeals.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white/8 px-3 py-2.5 ring-1 ring-white/12">
            <p className="text-[11px] font-medium text-emerald-100/70">Flagged</p>
            <p
              className={`mt-0.5 text-base font-bold tabular-nums sm:text-lg ${
                suspiciousCount > 0 ? "text-red-300" : "text-emerald-200"
              }`}
            >
              {suspiciousCount}
            </p>
          </div>
        </div>

        {combinedKobo > 0 ? (
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-emerald-100/75">
              <span>Verified share of deal value</span>
              <span className="tabular-nums">{verifiedPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/12">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#34F5B0] transition-all"
                style={{ width: `${verifiedPct}%` }}
              />
            </div>
          </div>
        ) : null}
      </section>

      {/* Segmented tab track */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Deal status filter"
          className="inline-flex h-11 items-center rounded-2xl border border-[var(--border)] bg-white p-1 shadow-xs"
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
                className={`h-9 rounded-xl px-3.5 text-xs font-semibold transition-all ${
                  active
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-[var(--text-muted)] hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Deal cards */}
      {visibleDeals.length === 0 ? (
        <section className="card-elevated flex flex-col items-center justify-center rounded-3xl px-4 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <ReceiptText className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-bold text-slate-900">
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
              className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-2xl bg-[var(--accent)] px-5 text-sm font-bold text-white shadow-sm hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create deal
            </Link>
          ) : null}
        </section>
      ) : (
        <ul className="space-y-3">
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
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-slate-700">
                      {initialsFor(deal.buyer_name)}
                    </div>

                    <Link
                      href={`/deal/${deal.id}`}
                      className="min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-slate-950">
                            {deal.buyer_name || "Customer"}
                          </p>
                          <StatusBadge status={deal.status} />
                        </div>
                        <p className="text-lg font-extrabold tracking-tight text-slate-950 tabular-nums">
                          {formatNairaCompact(deal.total_kobo)}
                        </p>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
                        {deal.delivery_location ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-slate-400" aria-hidden="true" />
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
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </Link>
                  </div>

                  {tab === "unpaid" ? (
                    <div className="mt-3 pl-[54px]">
                      <a
                        href={reminderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 sm:w-auto"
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
