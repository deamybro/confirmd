"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { ChainBadge } from "@/components/chain-badge";
import { DealStepper } from "@/components/deal-stepper";
import { StatusBadge } from "@/components/status-badge";
import { Timeline, type TimelineEventItem } from "@/components/timeline";
import { VerdictCard } from "@/components/verdict-card";
import { UNPAID_STATUSES } from "@/lib/deals/schemas";
import {
  buildWhatsAppReminderUrl,
  formatNaira,
  parseNairaInputToKobo,
} from "@/lib/format";
import type { ChainVerificationResult } from "@/lib/ledger";
import type { DealItem, DealStatus, Json } from "@/lib/types/database";
import {
  VERIFICATION_DISCLAIMER,
  type ScreenshotExtraction,
  type VerificationResult,
} from "@/lib/verification/schemas";

type DealDetailProps = {
  shareUrl: string;
  sharePath: string;
  initialDeal: {
    id: string;
    buyer_name: string;
    status: DealStatus;
    items: DealItem[];
    delivery_fee_kobo: number;
    total_kobo: number;
    delivery_location: string | null;
    notes: string | null;
    created_at: string;
  };
  initialEvents: TimelineEventItem[];
  initialChainCheck: ChainVerificationResult;
  initialScreenshotUrl: string | null;
  initialScreenshotExtracted: Record<string, Json | undefined> | null;
  initialReceiptToken: string | null;
  initialVerdictResult: VerificationResult | null;
};

function readStringField(
  record: Record<string, Json | undefined> | null,
  key: string,
): string {
  const val = record?.[key];
  return typeof val === "string" ? val : "";
}

function readKoboAsNairaField(
  record: Record<string, Json | undefined> | null,
  key: string,
): string {
  const val = record?.[key];
  return typeof val === "number" && Number.isFinite(val) ? String(val / 100) : "";
}

export function DealDetailClient({
  shareUrl,
  sharePath,
  initialDeal,
  initialEvents,
  initialChainCheck,
  initialScreenshotUrl,
  initialScreenshotExtracted,
  initialReceiptToken,
  initialVerdictResult,
}: DealDetailProps) {
  const [status, setStatus] = useState<DealStatus>(initialDeal.status);
  const [events, setEvents] = useState<TimelineEventItem[]>(initialEvents);
  const [chainCheck, setChainCheck] =
    useState<ChainVerificationResult>(initialChainCheck);
  const [receiptToken, setReceiptToken] = useState<string | null>(
    initialReceiptToken,
  );
  const [copied, setCopied] = useState(false);

  const [alertText, setAlertText] = useState("");
  const [useManualFields, setUseManualFields] = useState(false);
  const [manualAmountNaira, setManualAmountNaira] = useState(
    readKoboAsNairaField(initialScreenshotExtracted, "amount"),
  );
  const [manualSender, setManualSender] = useState(
    readStringField(initialScreenshotExtracted, "sender_name"),
  );
  const [manualReference, setManualReference] = useState(
    readStringField(initialScreenshotExtracted, "reference_or_session_id"),
  );
  const [manualTimestamp, setManualTimestamp] = useState(
    readStringField(initialScreenshotExtracted, "timestamp"),
  );

  const [verifying, setVerifying] = useState(false);
  const [verdictResult, setVerdictResult] = useState<VerificationResult | null>(
    initialVerdictResult,
  );
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  const [showOverride, setShowOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [actionBusy, setActionBusy] = useState<
    "dispatch" | "override" | "deliver" | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function refreshDeal() {
    const res = await fetch(`/api/deals/${initialDeal.id}`, {
      cache: "no-store",
    });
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

  function resolveEffectiveShareUrl(): string {
    if (
      typeof window !== "undefined" &&
      shareUrl.startsWith("http://localhost:3000")
    ) {
      return `${window.location.origin}${sharePath}`;
    }
    return shareUrl;
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(resolveEffectiveShareUrl());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setVerifying(true);
    setVerifyNotice(null);
    setActionError(null);

    let manualScreenshot: ScreenshotExtraction | undefined;
    if (useManualFields) {
      const amountKobo = manualAmountNaira.trim()
        ? parseNairaInputToKobo(manualAmountNaira)
        : null;
      if (manualAmountNaira.trim() && (amountKobo === null || amountKobo <= 0)) {
        setVerifying(false);
        setVerifyNotice("Enter a valid Naira amount for manual screenshot fields.");
        return;
      }

      let isoTimestamp: string | null = null;
      if (manualTimestamp.trim()) {
        const ms = Date.parse(manualTimestamp.trim());
        if (Number.isNaN(ms)) {
          setVerifying(false);
          setVerifyNotice(
            "Enter a valid screenshot date/time (e.g. 2026-12-18T14:30).",
          );
          return;
        }
        isoTimestamp = new Date(ms).toISOString();
      }

      manualScreenshot = {
        bank_app: readStringField(initialScreenshotExtracted, "bank_app") || null,
        amount: amountKobo,
        currency: "NGN",
        sender_name: manualSender.trim() || null,
        recipient_name:
          readStringField(initialScreenshotExtracted, "recipient_name") || null,
        reference_or_session_id: manualReference.trim() || null,
        timestamp: isoTimestamp,
        status_text:
          readStringField(initialScreenshotExtracted, "status_text") || null,
        visual_anomalies: Array.isArray(
          initialScreenshotExtracted?.visual_anomalies,
        )
          ? (initialScreenshotExtracted.visual_anomalies as string[])
          : [],
      };
    }

    try {
      const res = await fetch(`/api/deals/${initialDeal.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alert_text: alertText,
          manual_screenshot: manualScreenshot,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        result?: VerificationResult;
        receiptToken?: string | null;
        parseNotice?: string | null;
      };

      if (!res.ok || !data.result) {
        setVerifyNotice(data.error || "Verification could not run right now.");
        return;
      }

      setVerdictResult(data.result);
      if (data.parseNotice) setVerifyNotice(data.parseNotice);
      if (data.receiptToken) setReceiptToken(data.receiptToken);
      await refreshDeal();
    } catch {
      setVerifyNotice("Network error while verifying payment.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleDispatch(override: boolean) {
    setActionError(null);
    if (override && overrideReason.trim().length < 3) {
      setActionError("Enter a short reason before using Dispatch anyway.");
      return;
    }

    setActionBusy(override ? "override" : "dispatch");
    try {
      const res = await fetch(`/api/deals/${initialDeal.id}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          override
            ? { override: true, reason: overrideReason.trim() }
            : {},
        ),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || "Could not dispatch order.");
        return;
      }
      setShowOverride(false);
      setOverrideReason("");
      await refreshDeal();
    } catch {
      setActionError("Network error while updating dispatch status.");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleMarkDelivered() {
    setActionError(null);
    setActionBusy("deliver");
    try {
      const res = await fetch(`/api/deals/${initialDeal.id}/deliver`, {
        method: "POST",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || "Could not mark delivered.");
        return;
      }
      await refreshDeal();
    } catch {
      setActionError("Network error while marking delivered.");
    } finally {
      setActionBusy(null);
    }
  }

  const canVerify =
    status === "TERMS_CONFIRMED" ||
    status === "PAYMENT_REPORTED" ||
    status === "PAYMENT_NOT_FOUND" ||
    status === "PAYMENT_SUSPICIOUS";

  const canOverrideDispatch =
    status === "DEAL_CREATED" ||
    status === "TERMS_CONFIRMED" ||
    status === "PAYMENT_REPORTED" ||
    status === "PAYMENT_NOT_FOUND" ||
    status === "PAYMENT_SUSPICIOUS";

  const anomalies = Array.isArray(initialScreenshotExtracted?.visual_anomalies)
    ? (initialScreenshotExtracted.visual_anomalies as string[])
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to deals
        </Link>
        <ChainBadge check={chainCheck} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-12 md:items-start">
        <div className="min-w-0 space-y-4 sm:space-y-5 md:col-span-7">
          <section className="card-elevated overflow-hidden rounded-2xl sm:rounded-3xl">
            <div className="hero-obsidian px-4 py-5 text-white sm:px-6 sm:py-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-300/85">
                    {initialDeal.buyer_name || "Customer"}
                    {initialDeal.delivery_location ? (
                      <span className="ml-1.5 inline-flex items-center gap-1">
                        · <MapPin className="h-3 w-3 text-[#34F5B0]" aria-hidden="true" />
                        {initialDeal.delivery_location}
                      </span>
                    ) : null}
                  </p>
                  <h1 className="mt-1 break-words text-[clamp(1.75rem,7vw,2.5rem)] font-extrabold leading-none tracking-tight text-white tabular-nums">
                    {formatNaira(initialDeal.total_kobo)}
                  </h1>
                </div>
                <StatusBadge status={status} />
              </div>

              <div className="mt-5 rounded-2xl bg-white/6 px-2 py-3 ring-1 ring-white/10 sm:px-3.5 sm:py-3.5">
                <DealStepper status={status} />
              </div>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              <ul className="divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-[#121e33]/75 text-sm">
                {initialDeal.items.map((item, idx) => (
                  <li
                    key={`${item.name}-${idx}`}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <span className="min-w-0 truncate font-medium text-white">
                      {item.qty}× {item.name}
                    </span>
                    <span className="shrink-0 font-semibold text-slate-100 tabular-nums">
                      {formatNaira(item.qty * item.unit_price_kobo)}
                    </span>
                  </li>
                ))}
                <li className="flex items-center justify-between bg-[#0f1a2d]/90 px-4 py-2.5 text-xs text-[var(--text-muted)]">
                  <span>Delivery fee</span>
                  <span className="font-medium text-slate-200 tabular-nums">
                    {formatNaira(initialDeal.delivery_fee_kobo)}
                  </span>
                </li>
              </ul>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-white/6 px-3 text-xs font-semibold text-slate-100 hover:bg-white/12"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#34F5B0]" aria-hidden="true" />
                      Link copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy buyer link
                    </>
                  )}
                </button>
                <Link
                  href={sharePath}
                  target="_blank"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-white/6 px-3 text-xs font-semibold text-slate-100 hover:bg-white/12"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Buyer view
                </Link>
                {UNPAID_STATUSES.has(status) ? (
                  <a
                    href={buildWhatsAppReminderUrl({
                      buyerName: initialDeal.buyer_name,
                      totalKobo: initialDeal.total_kobo,
                      dealUrl: shareUrl,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#10E59B]/30 bg-[#10E59B]/12 px-3 text-xs font-semibold text-[#9FFBD7] hover:bg-[#10E59B]/20"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Remind on WhatsApp
                  </a>
                ) : null}
                {receiptToken ? (
                  <Link
                    href={`/r/${receiptToken}`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#10E59B]/30 bg-[#10E59B]/12 px-3 text-xs font-semibold text-[#9FFBD7] hover:bg-[#10E59B]/20"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    Receipt
                  </Link>
                ) : null}
              </div>
            </div>
          </section>

          {verdictResult ? <VerdictCard result={verdictResult} /> : null}

          {initialScreenshotUrl ? (
            <section className="card-elevated rounded-3xl p-5">
              <p className="mb-3 text-sm font-bold text-white">
                Buyer screenshot evidence
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={initialScreenshotUrl}
                    alt="Buyer uploaded transfer screenshot"
                    className="max-h-72 w-full rounded-2xl border border-white/10 bg-[#060b14] object-contain"
                  />
                </div>
                <div className="space-y-3 text-xs sm:col-span-7">
                  <dl className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-white/8 bg-[#121e33]/75 p-2.5">
                      <dt className="text-[var(--text-muted)]">Bank app</dt>
                      <dd className="mt-0.5 font-semibold text-white">
                        {readStringField(initialScreenshotExtracted, "bank_app") || "—"}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-[#121e33]/75 p-2.5">
                      <dt className="text-[var(--text-muted)]">Amount</dt>
                      <dd className="mt-0.5 font-semibold text-white tabular-nums">
                        {typeof initialScreenshotExtracted?.amount === "number"
                          ? formatNaira(initialScreenshotExtracted.amount)
                          : "—"}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-[#121e33]/75 p-2.5">
                      <dt className="text-[var(--text-muted)]">Sender</dt>
                      <dd className="mt-0.5 font-semibold text-white">
                        {readStringField(initialScreenshotExtracted, "sender_name") || "—"}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-[#121e33]/75 p-2.5">
                      <dt className="text-[var(--text-muted)]">Reference</dt>
                      <dd className="mt-0.5 break-all font-mono text-[11px] font-medium text-[#9FFBD7]">
                        {readStringField(
                          initialScreenshotExtracted,
                          "reference_or_session_id",
                        ) || "—"}
                      </dd>
                    </div>
                  </dl>
                  {anomalies.length > 0 ? (
                    <div className="rounded-xl border border-white/10 bg-[#121e33]/75 p-3 text-[11px] text-slate-300">
                      <span className="font-semibold text-white">
                        Visual hints (weak signal):{" "}
                      </span>
                      {anomalies.join("; ")}
                    </div>
                  ) : null}
                </div>
              </div>
            </section>
          ) : null}
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-5 md:sticky md:top-20 md:col-span-5">
          <section className="card-elevated rounded-2xl p-4 sm:rounded-3xl sm:p-5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#10E59B]/14 text-[#34F5B0] ring-1 ring-[#10E59B]/25">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold tracking-tight text-white">
                Verify bank alert
              </h2>
            </div>

            {canVerify ? (
              <form onSubmit={handleVerify} className="mt-4 space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="bank-alert-input"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    Paste your SMS or email credit alert
                  </label>
                  <textarea
                    id="bank-alert-input"
                    rows={5}
                    value={alertText}
                    onChange={(e) => setAlertText(e.target.value)}
                    placeholder="Paste your real GTBank, Access, Zenith, OPay, Moniepoint, or other bank alert here…"
                    className="input-dark w-full rounded-2xl p-3 text-sm"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setUseManualFields((prev) => !prev)}
                  className="text-xs font-semibold text-[#34F5B0] hover:underline"
                >
                  {useManualFields
                    ? "Hide manual screenshot fields"
                    : "AI missed a field? Enter manually"}
                </button>

                {useManualFields ? (
                  <div className="grid grid-cols-1 gap-2 rounded-2xl border border-white/10 bg-[#121e33]/75 p-3">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={manualAmountNaira}
                      onChange={(e) => setManualAmountNaira(e.target.value)}
                      placeholder="Screenshot amount (₦)"
                      className="input-dark h-10 rounded-xl px-3 text-sm tabular-nums"
                    />
                    <input
                      type="text"
                      value={manualSender}
                      onChange={(e) => setManualSender(e.target.value)}
                      placeholder="Sender name on screenshot"
                      className="input-dark h-10 rounded-xl px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={manualReference}
                      onChange={(e) => setManualReference(e.target.value)}
                      placeholder="Reference / session ID"
                      className="input-dark h-10 rounded-xl px-3 font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={manualTimestamp}
                      onChange={(e) => setManualTimestamp(e.target.value)}
                      placeholder="Timestamp (e.g. 2026-12-18T14:30Z)"
                      className="input-dark h-10 rounded-xl px-3 text-xs"
                    />
                  </div>
                ) : null}

                {verifyNotice ? (
                  <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
                    {verifyNotice}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={verifying}
                  className="btn-primary inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold disabled:opacity-60"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Checking alert…
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Check payment
                    </>
                  )}
                </button>
              </form>
            ) : (
              <p className="mt-3 rounded-xl border border-white/8 bg-[#121e33]/75 px-3 py-2.5 text-xs text-[var(--text-muted)]">
                {status === "DEAL_CREATED"
                  ? "Waiting for buyer to confirm terms before verification opens."
                  : "Payment verification is closed for this deal."}
              </p>
            )}

            <p className="mt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
              {VERIFICATION_DISCLAIMER}
            </p>
          </section>

          {status !== "DELIVERED" ? (
            <section className="card-elevated space-y-3 rounded-3xl p-5">
              <h2 className="text-sm font-bold text-white">Fulfillment</h2>

              {actionError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-400/30 bg-rose-500/15 p-3 text-xs text-rose-100"
                >
                  {actionError}
                </div>
              ) : null}

              {status === "PAYMENT_VERIFIED" ? (
                <button
                  type="button"
                  onClick={() => handleDispatch(false)}
                  disabled={actionBusy !== null}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 text-sm font-bold text-white hover:bg-white/16 disabled:opacity-60"
                >
                  {actionBusy === "dispatch" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Truck className="h-4 w-4 text-[#34F5B0]" aria-hidden="true" />
                  )}
                  Mark dispatched
                </button>
              ) : null}

              {status === "DISPATCHED" ? (
                <button
                  type="button"
                  onClick={handleMarkDelivered}
                  disabled={actionBusy !== null}
                  className="btn-primary inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold disabled:opacity-60"
                >
                  {actionBusy === "deliver" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  )}
                  Mark delivered manually
                </button>
              ) : null}

              {canOverrideDispatch ? (
                <div className="space-y-2.5">
                  {!showOverride ? (
                    <button
                      type="button"
                      onClick={() => setShowOverride(true)}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-400/18"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Dispatch anyway (logged override)
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3">
                      <p className="text-xs font-medium text-amber-100">
                        This override is permanently recorded in the hash chain.
                      </p>
                      <input
                        type="text"
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="Reason (e.g. confirmed in bank app directly)"
                        className="input-dark h-10 w-full rounded-xl px-3 text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleDispatch(true)}
                          disabled={actionBusy !== null}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-bold text-amber-950 hover:bg-amber-300 disabled:opacity-60"
                        >
                          {actionBusy === "override" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : null}
                          Confirm override
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowOverride(false);
                            setOverrideReason("");
                          }}
                          className="inline-flex h-10 items-center justify-center rounded-xl border border-white/15 bg-white/6 px-3 text-xs font-semibold text-slate-200"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </section>
          ) : null}

          <section className="card-elevated rounded-3xl p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">
                Hash-chained timeline
              </h2>
              <span className="rounded-full border border-white/10 bg-white/6 px-2 py-0.5 text-[11px] font-semibold text-slate-300 tabular-nums">
                {events.length} {events.length === 1 ? "event" : "events"}
              </span>
            </div>
            <Timeline events={events} />
          </section>
        </div>
      </div>
    </div>
  );
}
