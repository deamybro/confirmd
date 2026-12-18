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
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { ChainBadge } from "@/components/chain-badge";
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
          className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to deals
        </Link>
        <ChainBadge check={chainCheck} />
      </div>

      {/* Deal summary header card */}
      <section className="rounded-2xl border border-[var(--border)] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {initialDeal.buyer_name || "Customer"}
              {initialDeal.delivery_location
                ? ` · ${initialDeal.delivery_location}`
                : ""}
            </p>
            <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">
              {formatNaira(initialDeal.total_kobo)}
            </h1>
          </div>
          <StatusBadge status={status} />
        </div>

        <ul className="mt-3 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-slate-50/60 text-sm">
          {initialDeal.items.map((item, idx) => (
            <li
              key={`${item.name}-${idx}`}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <span className="min-w-0 truncate text-slate-800">
                {item.qty}× {item.name}
              </span>
              <span className="shrink-0 font-medium text-slate-900 tabular-nums">
                {formatNaira(item.qty * item.unit_price_kobo)}
              </span>
            </li>
          ))}
          <li className="flex items-center justify-between px-3 py-2 text-xs text-[var(--text-muted)]">
            <span>Delivery fee</span>
            <span className="tabular-nums">
              {formatNaira(initialDeal.delivery_fee_kobo)}
            </span>
          </li>
        </ul>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-green-700" aria-hidden="true" />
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
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Preview buyer page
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
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-green-200 bg-green-50 px-3 text-xs font-medium text-green-800 hover:bg-green-100"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              WhatsApp reminder
            </a>
          ) : null}
          {receiptToken ? (
            <Link
              href={`/r/${receiptToken}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-green-200 bg-green-50 px-3 text-xs font-medium text-green-800 hover:bg-green-100"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Receipt
            </Link>
          ) : null}
        </div>
      </section>

      {/* Hero verdict card if freshly verified */}
      {verdictResult ? <VerdictCard result={verdictResult} /> : null}

      {/* Payment verification panel */}
      <section className="rounded-2xl border border-[var(--border)] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-base font-semibold tracking-tight text-slate-950">
            Verify payment against your bank alert
          </h2>
        </div>

        {/* Uploaded screenshot preview + extracted fields */}
        {initialScreenshotUrl ? (
          <div className="mt-4 grid grid-cols-1 gap-4 rounded-xl border border-[var(--border)] bg-slate-50/70 p-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={initialScreenshotUrl}
                alt="Buyer uploaded transfer screenshot"
                className="max-h-72 w-full rounded-lg border border-[var(--border)] bg-white object-contain"
              />
            </div>
            <div className="space-y-2 text-xs sm:col-span-7">
              <p className="font-semibold text-slate-900">
                Extracted from screenshot
              </p>
              <dl className="grid grid-cols-2 gap-x-2 gap-y-1.5">
                <div>
                  <dt className="text-slate-500">Bank app</dt>
                  <dd className="font-medium text-slate-900">
                    {readStringField(initialScreenshotExtracted, "bank_app") || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Amount</dt>
                  <dd className="font-medium text-slate-900 tabular-nums">
                    {typeof initialScreenshotExtracted?.amount === "number"
                      ? formatNaira(initialScreenshotExtracted.amount)
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Sender</dt>
                  <dd className="font-medium text-slate-900">
                    {readStringField(initialScreenshotExtracted, "sender_name") || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Reference</dt>
                  <dd className="break-all font-mono text-[11px] font-medium text-slate-900">
                    {readStringField(
                      initialScreenshotExtracted,
                      "reference_or_session_id",
                    ) || "—"}
                  </dd>
                </div>
              </dl>
              {anomalies.length > 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-600">
                  <span className="font-semibold text-slate-700">
                    Visual hints (weak signal):{" "}
                  </span>
                  {anomalies.join("; ")}
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="mt-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-slate-50 px-3 py-3 text-xs text-[var(--text-muted)]">
            No buyer screenshot uploaded yet. You can still paste your real bank
            credit alert below to verify directly against the deal total.
          </p>
        )}

        {canVerify ? (
          <form onSubmit={handleVerify} className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="bank-alert-input"
                className="block text-sm font-medium text-slate-900"
              >
                Paste your bank alert (SMS or email body)
              </label>
              <textarea
                id="bank-alert-input"
                rows={4}
                value={alertText}
                onChange={(e) => setAlertText(e.target.value)}
                placeholder="Paste your real GTBank, Access, Zenith, OPay, Moniepoint, or other bank alert text here…"
                className="w-full rounded-xl border border-[var(--border-strong)] bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
              />
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setUseManualFields((prev) => !prev)}
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                {useManualFields
                  ? "Hide manual screenshot fields"
                  : "AI missed a screenshot field? Enter manually"}
              </button>
            </div>

            {useManualFields ? (
              <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--border)] bg-slate-50 p-3 sm:grid-cols-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={manualAmountNaira}
                  onChange={(e) => setManualAmountNaira(e.target.value)}
                  placeholder="Screenshot amount (₦)"
                  className="h-10 rounded-lg border border-[var(--border-strong)] bg-white px-3 text-sm tabular-nums"
                />
                <input
                  type="text"
                  value={manualSender}
                  onChange={(e) => setManualSender(e.target.value)}
                  placeholder="Sender name on screenshot"
                  className="h-10 rounded-lg border border-[var(--border-strong)] bg-white px-3 text-sm"
                />
                <input
                  type="text"
                  value={manualReference}
                  onChange={(e) => setManualReference(e.target.value)}
                  placeholder="Reference / session ID"
                  className="h-10 rounded-lg border border-[var(--border-strong)] bg-white px-3 font-mono text-xs"
                />
                <input
                  type="text"
                  value={manualTimestamp}
                  onChange={(e) => setManualTimestamp(e.target.value)}
                  placeholder="Timestamp (e.g. 2026-12-18T14:30Z)"
                  className="h-10 rounded-lg border border-[var(--border-strong)] bg-white px-3 text-xs"
                />
              </div>
            ) : null}

            {verifyNotice ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {verifyNotice}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={verifying}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white transition-transform hover:bg-[var(--accent-hover)] active:scale-[0.985] disabled:opacity-60"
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
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            {status === "DEAL_CREATED"
              ? "Waiting for buyer to confirm terms before running verification."
              : "Payment verification is closed for this deal."}
          </p>
        )}

        <p className="mt-3 text-xs text-slate-500">{VERIFICATION_DISCLAIMER}</p>
      </section>

      {/* Fulfillment actions */}
      {status !== "DELIVERED" ? (
        <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-white p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900">Fulfillment</h2>

          {actionError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              {actionError}
            </div>
          ) : null}

          {status === "PAYMENT_VERIFIED" ? (
            <button
              type="button"
              onClick={() => handleDispatch(false)}
              disabled={actionBusy !== null}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {actionBusy === "dispatch" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Truck className="h-4 w-4" aria-hidden="true" />
              )}
              Mark dispatched
            </button>
          ) : null}

          {status === "DISPATCHED" ? (
            <button
              type="button"
              onClick={handleMarkDelivered}
              disabled={actionBusy !== null}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-green-700 px-4 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-60"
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
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Dispatch anyway (logged override)
                </button>
              ) : (
                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <p className="text-xs font-medium text-amber-900">
                    Dispatching before payment is verified will be permanently
                    recorded in the timeline.
                  </p>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Reason (e.g. confirmed in bank app directly)"
                    className="h-10 w-full rounded-lg border border-amber-300 bg-white px-3 text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleDispatch(true)}
                      disabled={actionBusy !== null}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-700 px-3 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                    >
                      {actionBusy === "override" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : null}
                      Confirm override & dispatch
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowOverride(false);
                        setOverrideReason("");
                      }}
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-white px-3 text-xs font-medium text-slate-700"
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

      {/* Timeline */}
      <section className="rounded-2xl border border-[var(--border)] bg-white p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Hash-chained timeline
          </h2>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            {events.length} {events.length === 1 ? "event" : "events"}
          </span>
        </div>
        <Timeline events={events} />
      </section>
    </div>
  );
}
