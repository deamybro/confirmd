"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ChevronRight,
  MessageCircle,
  Plus,
  ReceiptText,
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

  const visibleDeals =
    tab === "active"
      ? activeDeals
      : tab === "unpaid"
        ? unpaidDeals
        : completedDeals;

  return (
    <div className="space-y-5">
      {/* Compact KPI summary */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--border)] bg-white p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Verified volume
          </p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
            {formatNairaCompact(verifiedTotalKobo)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-white p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Unpaid ({unpaidDeals.length})
          </p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-amber-700 tabular-nums">
            {formatNairaCompact(unpaidTotalKobo)}
          </p>
        </div>
      </section>

      {/* Tabs + primary action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Deal status filter"
          className="inline-flex h-10 items-center rounded-xl bg-[var(--surface-subtle)] p-[3px]"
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
                className={`h-8 rounded-lg px-3 text-xs font-medium transition-all ${
                  active
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-[var(--text-muted)] hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <Link
          href="/new"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-sm font-semibold text-white transition-transform hover:bg-[var(--accent-hover)] active:scale-[0.985]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New deal
        </Link>
      </div>

      {/* Deal list */}
      <section className="rounded-2xl border border-[var(--border)] bg-white">
        {visibleDeals.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <ReceiptText className="h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-900">
              {tab === "unpaid"
                ? "No unpaid deals right now"
                : tab === "completed"
                  ? "No completed deals yet"
                  : "No active deals yet"}
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Paste a customer chat to create your first shareable deal link.
            </p>
            {tab === "active" ? (
              <Link
                href="/new"
                className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create deal
              </Link>
            ) : null}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {visibleDeals.map((deal) => {
              const reminderUrl = buildWhatsAppReminderUrl({
                buyerName: deal.buyer_name,
                totalKobo: deal.total_kobo,
                dealUrl: `${appBaseUrl}/d/${deal.public_token}`,
              });
              return (
                <li key={deal.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/deal/${deal.id}`}
                      className="min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-950">
                          {deal.buyer_name || "Customer"}
                        </p>
                        <StatusBadge status={deal.status} />
                      </div>
                      <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                        {formatNairaCompact(deal.total_kobo)}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {deal.delivery_location
                          ? `${deal.delivery_location} · `
                          : ""}
                        {formatShortDateTime(deal.created_at)}
                      </p>
                    </Link>

                    <Link
                      href={`/deal/${deal.id}`}
                      aria-label="Open deal"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </Link>
                  </div>

                  {tab === "unpaid" ? (
                    <div className="mt-3">
                      <a
                        href={reminderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-green-200 bg-green-50 px-3 text-xs font-semibold text-green-800 hover:bg-green-100 sm:w-auto"
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        Send WhatsApp reminder
                      </a>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
