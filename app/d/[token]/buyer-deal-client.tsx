"use client";

import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import {
  CheckCircle2,
  FileText,
  Handshake,
  Loader2,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { ChainBadge } from "@/components/chain-badge";
import { StatusBadge } from "@/components/status-badge";
import { Timeline, type TimelineEventItem } from "@/components/timeline";
import { formatNaira } from "@/lib/format";
import type { ChainVerificationResult } from "@/lib/ledger";
import type { DealItem, DealStatus } from "@/lib/types/database";
import { VERIFICATION_DISCLAIMER } from "@/lib/verification/schemas";

type BuyerDealProps = {
  token: string;
  sellerName: string;
  initialDeal: {
    buyer_name: string;
    status: DealStatus;
    items: DealItem[];
    delivery_fee_kobo: number;
    total_kobo: number;
    delivery_location: string | null;
    notes: string | null;
  };
  initialEvents: TimelineEventItem[];
  initialChainCheck: ChainVerificationResult;
  initialReceiptToken: string | null;
};

export function BuyerDealClient({
  token,
  sellerName,
  initialDeal,
  initialEvents,
  initialChainCheck,
  initialReceiptToken,
}: BuyerDealProps) {
  const [status, setStatus] = useState<DealStatus>(initialDeal.status);
  const [events, setEvents] = useState<TimelineEventItem[]>(initialEvents);
  const [chainCheck, setChainCheck] =
    useState<ChainVerificationResult>(initialChainCheck);
  const [receiptToken, setReceiptToken] = useState<string | null>(
    initialReceiptToken,
  );
  const [busyAction, setBusyAction] = useState<
    "terms" | "upload" | "deliver" | null
  >(null);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  async function refreshDeal() {
    const res = await fetch(`/api/public/deals/${token}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as {
      deal: { status: DealStatus };
      events: TimelineEventItem[];
      chainCheck: ChainVerificationResult;
      receipt: { public_token: string } | null;
    };
    setStatus(data.deal.status);
    setEvents(data.events);
    setChainCheck(data.chainCheck);
    setReceiptToken(data.receipt?.public_token ?? null);
  }

  async function handleConfirmTerms() {
    setBusyAction("terms");
    setFeedback(null);
    try {
      const res = await fetch(`/api/public/deals/${token}/confirm-terms`, {
        method: "POST",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          tone: "error",
          text: data.error || "Could not confirm terms.",
        });
        return;
      }
      await refreshDeal();
      setFeedback({
        tone: "ok",
        text: "Terms confirmed. You can now upload your transfer screenshot after paying.",
      });
    } catch {
      setFeedback({ tone: "error", text: "Network error. Please try again." });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setFeedback({
        tone: "error",
        text: "Screenshot must be 5 MB or smaller.",
      });
      return;
    }

    setBusyAction("upload");
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(`/api/public/deals/${token}/screenshot`, {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setFeedback({
          tone: "error",
          text: data.error || "Could not upload screenshot.",
        });
        return;
      }
      await refreshDeal();
      setFeedback({
        tone: "ok",
        text:
          data.message ||
          "Screenshot uploaded. Your seller can now match it against their bank alert.",
      });
    } catch {
      setFeedback({ tone: "error", text: "Upload failed. Check your connection." });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmDelivered() {
    setBusyAction("deliver");
    setFeedback(null);
    try {
      const res = await fetch(`/api/public/deals/${token}/deliver`, {
        method: "POST",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          tone: "error",
          text: data.error || "Could not confirm delivery.",
        });
        return;
      }
      await refreshDeal();
      setFeedback({ tone: "ok", text: "Delivery confirmed. Thank you!" });
    } catch {
      setFeedback({ tone: "error", text: "Network error. Please try again." });
    } finally {
      setBusyAction(null);
    }
  }

  const canUploadScreenshot =
    status === "TERMS_CONFIRMED" ||
    status === "PAYMENT_REPORTED" ||
    status === "PAYMENT_NOT_FOUND" ||
    status === "PAYMENT_SUSPICIOUS";

  const subtotalKobo = initialDeal.items.reduce(
    (sum, item) => sum + item.qty * item.unit_price_kobo,
    0,
  );

  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg px-4 py-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          Confirmd
        </div>
        <ChainBadge check={chainCheck} />
      </div>

      <section className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Order with {sellerName}
            </p>
            <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
              {formatNaira(initialDeal.total_kobo)}
            </h1>
          </div>
          <StatusBadge status={status} />
        </div>

        <div className="mt-4 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-slate-50/50">
          {initialDeal.items.map((item, idx) => (
            <div
              key={`${item.name}-${idx}`}
              className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">{item.name}</p>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {item.qty} × {formatNaira(item.unit_price_kobo)}
                </p>
              </div>
              <p className="shrink-0 font-medium text-slate-900 tabular-nums">
                {formatNaira(item.qty * item.unit_price_kobo)}
              </p>
            </div>
          ))}
          <div className="flex items-center justify-between px-3 py-2 text-xs text-[var(--text-muted)]">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatNaira(subtotalKobo)}</span>
          </div>
          <div className="flex items-center justify-between px-3 py-2 text-xs text-[var(--text-muted)]">
            <span>
              Delivery
              {initialDeal.delivery_location
                ? ` (${initialDeal.delivery_location})`
                : ""}
            </span>
            <span className="tabular-nums">
              {formatNaira(initialDeal.delivery_fee_kobo)}
            </span>
          </div>
        </div>

        {initialDeal.notes ? (
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <span className="font-semibold">Notes:</span> {initialDeal.notes}
          </p>
        ) : null}

        {feedback ? (
          <div
            role={feedback.tone === "error" ? "alert" : "status"}
            className={`mt-4 flex items-start gap-2 rounded-xl border p-3 text-sm ${
              feedback.tone === "ok"
                ? "border-green-200 bg-green-50 text-green-900"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {feedback.tone === "ok" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-700" aria-hidden="true" />
            ) : (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            )}
            <p>{feedback.text}</p>
          </div>
        ) : null}

        {/* Primary buyer step */}
        <div className="mt-5 space-y-3">
          {status === "DEAL_CREATED" ? (
            <button
              type="button"
              onClick={handleConfirmTerms}
              disabled={busyAction !== null}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white transition-transform hover:bg-[var(--accent-hover)] active:scale-[0.985] disabled:opacity-60"
            >
              {busyAction === "terms" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Confirming…
                </>
              ) : (
                <>
                  <Handshake className="h-4 w-4" aria-hidden="true" />
                  Confirm terms
                </>
              )}
            </button>
          ) : null}

          {canUploadScreenshot ? (
            <div className="space-y-2">
              <label
                htmlFor="buyer-screenshot"
                className={`flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--accent)] bg-teal-50/50 px-4 text-sm font-semibold text-[var(--accent)] transition-colors hover:bg-teal-50 ${
                  busyAction !== null ? "pointer-events-none opacity-60" : ""
                }`}
              >
                {busyAction === "upload" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Uploading screenshot…
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    {status === "PAYMENT_REPORTED" ||
                    status === "PAYMENT_SUSPICIOUS" ||
                    status === "PAYMENT_NOT_FOUND"
                      ? "Upload a clearer transfer screenshot"
                      : "Upload transfer screenshot"}
                  </>
                )}
              </label>
              <input
                id="buyer-screenshot"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileUpload}
                className="sr-only"
              />
              <p className="text-center text-xs text-[var(--text-muted)]">
                JPEG, PNG, or WebP · max 5 MB. Nothing moves money here.
              </p>
            </div>
          ) : null}

          {status === "DISPATCHED" ? (
            <button
              type="button"
              onClick={handleConfirmDelivered}
              disabled={busyAction !== null}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-green-700 px-4 text-sm font-semibold text-white transition-transform hover:bg-green-800 active:scale-[0.985] disabled:opacity-60"
            >
              {busyAction === "deliver" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Confirming…
                </>
              ) : (
                <>
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  I received it
                </>
              )}
            </button>
          ) : null}

          {receiptToken ? (
            <Link
              href={`/r/${receiptToken}`}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-white px-4 text-sm font-medium text-slate-900 hover:bg-slate-50"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              View verified receipt
            </Link>
          ) : null}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-[var(--border)] bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Timeline</h2>
        <Timeline events={events} />
      </section>

      <p className="mt-5 text-center text-xs leading-relaxed text-slate-500">
        {VERIFICATION_DISCLAIMER}
      </p>
    </main>
  );
}
