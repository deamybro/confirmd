"use client";

import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Handshake,
  Loader2,
  Lock,
  MapPin,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
  StickyNote,
  UploadCloud,
} from "lucide-react";
import { ConfirmdLogo } from "@/components/brand-logo";
import { ChainBadge } from "@/components/chain-badge";
import { DealStepper } from "@/components/deal-stepper";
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

function sellerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return (parts[0]?.[0] ?? "C").toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
}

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
        text: "Terms confirmed! Once you pay via your bank app, upload the transfer screenshot below.",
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
    <div className="min-h-dvh pb-12">
      {/* Frosted dark brand bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[#060b14]/82 backdrop-blur-xl">
        <div className="mx-auto flex h-14 sm:h-16 max-w-6xl items-center justify-between gap-2 px-3.5 sm:px-6 lg:px-8">
          <ConfirmdLogo
            dark
            size="sm"
            sublabel="Verified deal link · No login needed"
            hideSublabelOnMobile
          />
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[10px] font-medium text-slate-300 md:inline-flex">
              <Lock className="mr-1 h-3 w-3 text-[#34F5B0]" aria-hidden="true" />
              {token.slice(0, 8)}
            </span>
            <ChainBadge check={chainCheck} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-3.5 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-12 md:items-start">
          {/* LEFT: Deep Midnight hero order card */}
          <div className="min-w-0 space-y-4 md:col-span-7">
            <section className="card-elevated overflow-hidden rounded-2xl sm:rounded-3xl">
              <div className="hero-obsidian px-4 py-5 text-white sm:px-7 sm:py-7">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-sm font-bold tracking-tight text-[#34F5B0] ring-1 ring-white/18">
                      {sellerInitials(sellerName)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-300/80">
                        Order with
                      </p>
                      <p className="truncate text-base font-bold tracking-tight text-white">
                        {sellerName}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={status} />
                </div>

                <div className="mt-6">
                  {initialDeal.buyer_name?.trim() ? (
                    <p className="mb-1 text-xs font-medium text-slate-300">
                      Hi {initialDeal.buyer_name.trim()}, please review your order
                    </p>
                  ) : null}
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#34F5B0]">
                    Total due
                  </p>
                  <p className="mt-1 break-words text-[clamp(1.85rem,7.5vw,2.75rem)] font-extrabold leading-none tracking-[-0.03em] text-white tabular-nums">
                    {formatNaira(initialDeal.total_kobo)}
                  </p>
                </div>

                <div className="mt-5 rounded-2xl bg-white/6 px-2 py-3 ring-1 ring-white/10 sm:mt-6 sm:px-4 sm:py-3.5">
                  <DealStepper status={status} />
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-medium text-slate-200/85">
                  <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
                    <Lock className="h-3 w-3 text-[#34F5B0]" aria-hidden="true" />
                    Hash-chained log
                  </span>
                  <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
                    <ShieldCheck className="h-3 w-3 text-[#34F5B0]" aria-hidden="true" />
                    Exact kobo match
                  </span>
                </div>
              </div>

              {/* Dark recessed itemized breakdown */}
              <div className="p-4 sm:p-6">
                <div className="mb-3 flex items-center justify-between">
                  <h1 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Order summary
                  </h1>
                  <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
                    {initialDeal.items.length}{" "}
                    {initialDeal.items.length === 1 ? "item" : "items"}
                  </span>
                </div>

                <div className="divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-[#121e33]/75">
                  {initialDeal.items.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex items-start justify-between gap-3 px-3.5 py-3 text-sm sm:items-center sm:px-4 sm:py-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-semibold text-white">
                          {item.name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] tabular-nums">
                          {item.qty} × {formatNaira(item.unit_price_kobo)}
                        </p>
                      </div>
                      <p className="shrink-0 whitespace-nowrap font-semibold text-slate-100 tabular-nums">
                        {formatNaira(item.qty * item.unit_price_kobo)}
                      </p>
                    </div>
                  ))}
                  <div className="flex items-center justify-between bg-[#0f1a2d]/90 px-4 py-2.5 text-xs text-[var(--text-muted)]">
                    <span>Subtotal</span>
                    <span className="font-medium text-slate-200 tabular-nums">
                      {formatNaira(subtotalKobo)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-[#0f1a2d]/90 px-4 py-2.5 text-xs text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#34F5B0]/80" aria-hidden="true" />
                      Delivery
                      {initialDeal.delivery_location
                        ? ` · ${initialDeal.delivery_location}`
                        : ""}
                    </span>
                    <span className="font-medium text-slate-200 tabular-nums">
                      {formatNaira(initialDeal.delivery_fee_kobo)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-[#152542] px-4 py-3.5 text-sm font-bold text-white">
                    <span>Total amount</span>
                    <span className="text-[#34F5B0] tabular-nums">
                      {formatNaira(initialDeal.total_kobo)}
                    </span>
                  </div>
                </div>

                {initialDeal.notes ? (
                  <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-white/8 bg-[#121e33]/75 px-3.5 py-3 text-xs text-slate-300">
                    <StickyNote
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    <div>
                      <span className="font-semibold text-white">Notes: </span>
                      {initialDeal.notes}
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          </div>

          {/* RIGHT: Sticky Action + Timeline Rail */}
          <div className="min-w-0 space-y-4 md:sticky md:top-20 md:col-span-5">
            <section className="card-elevated rounded-2xl p-4 sm:rounded-3xl sm:p-5">
              <h2 className="text-sm font-bold tracking-tight text-white">
                {status === "DEAL_CREATED"
                  ? "Step 1 · Confirm order terms"
                  : canUploadScreenshot
                    ? status === "PAYMENT_SUSPICIOUS"
                      ? "Action needed · Upload clearer proof"
                      : "Step 2 · Submit transfer proof"
                    : status === "PAYMENT_VERIFIED"
                      ? "Payment verified"
                      : status === "DISPATCHED"
                        ? "Step 3 · Confirm delivery"
                        : "Order completed"}
              </h2>

              {status === "PAYMENT_SUSPICIOUS" ? (
                <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-500/14 p-3 text-xs leading-relaxed text-rose-100">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-300"
                    aria-hidden="true"
                  />
                  <p>
                    Your seller flagged a mismatch with the last payment check.
                    Upload a clearer transfer screenshot or message your seller.
                  </p>
                </div>
              ) : null}

              {feedback ? (
                <div
                  role={feedback.tone === "error" ? "alert" : "status"}
                  className={`mt-3 flex items-start gap-2 rounded-2xl border p-3 text-xs leading-relaxed ${
                    feedback.tone === "ok"
                      ? "border-[#10E59B]/30 bg-[#10E59B]/12 text-[#9FFBD7]"
                      : "border-rose-400/30 bg-rose-500/14 text-rose-100"
                  }`}
                >
                  {feedback.tone === "ok" ? (
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#34F5B0]"
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-300"
                      aria-hidden="true"
                    />
                  )}
                  <p>{feedback.text}</p>
                </div>
              ) : null}

              <div className="mt-4 space-y-3">
                {status === "DEAL_CREATED" ? (
                  <>
                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                      Review the items, delivery fee, and total. Tap below to
                      lock in these terms before sending your transfer.
                    </p>
                    <button
                      type="button"
                      onClick={handleConfirmTerms}
                      disabled={busyAction !== null}
                      className="btn-primary inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold disabled:opacity-60"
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
                  </>
                ) : null}

                {canUploadScreenshot ? (
                  <div className="space-y-2.5">
                    <label
                      htmlFor="buyer-screenshot"
                      className={`group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#10E59B]/35 bg-[#10E59B]/6 px-4 py-6 text-center transition-all hover:border-[#10E59B]/65 hover:bg-[#10E59B]/10 ${
                        busyAction !== null ? "pointer-events-none opacity-60" : ""
                      }`}
                    >
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#10E59B] text-[#06131c] shadow-lg shadow-[#10E59B]/25 transition-transform group-hover:-translate-y-0.5">
                        {busyAction === "upload" ? (
                          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                        ) : (
                          <UploadCloud className="h-5 w-5" aria-hidden="true" />
                        )}
                      </div>
                      <span className="text-sm font-bold text-white">
                        {busyAction === "upload"
                          ? "Uploading screenshot…"
                          : status === "PAYMENT_REPORTED" ||
                              status === "PAYMENT_SUSPICIOUS" ||
                              status === "PAYMENT_NOT_FOUND"
                            ? "Upload a clearer transfer screenshot"
                            : "Tap to upload transfer screenshot"}
                      </span>
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        JPEG, PNG, or WebP · Max 5 MB
                      </span>
                    </label>
                    <input
                      id="buyer-screenshot"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </div>
                ) : null}

                {status === "DISPATCHED" ? (
                  <button
                    type="button"
                    onClick={handleConfirmDelivered}
                    disabled={busyAction !== null}
                    className="btn-primary inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold disabled:opacity-60"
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
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/14 bg-white/6 px-4 text-sm font-semibold text-white transition-all hover:bg-white/10 active:scale-[0.985]"
                  >
                    <FileText className="h-4 w-4 text-[#34F5B0]" aria-hidden="true" />
                    View verified receipt
                  </Link>
                ) : null}
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/8 bg-[#121e33]/75 px-3 py-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
                <ShieldCheck
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#34F5B0]"
                  aria-hidden="true"
                />
                <p>Nothing moves money here. {VERIFICATION_DISCLAIMER}</p>
              </div>
            </section>

            {/* Dark Timeline card */}
            <section className="card-elevated rounded-2xl p-4 sm:rounded-3xl sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold tracking-tight text-white">
                  Order timeline
                </h2>
                <span className="rounded-full border border-white/10 bg-white/6 px-2 py-0.5 text-[11px] font-semibold text-slate-300 tabular-nums">
                  {events.length} {events.length === 1 ? "event" : "events"}
                </span>
              </div>
              <Timeline events={events} />
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
