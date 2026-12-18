import type { ParsedAlert } from "@/lib/parsers";
import { compareSenderNames } from "./names";
import {
  VERIFICATION_DISCLAIMER,
  type ExtraSignal,
  type ScreenshotExtraction,
  type VerificationChecks,
  type VerificationReason,
  type VerificationResult,
} from "./schemas";

export const DEFAULT_TIME_WINDOW_HOURS = 24;

const SUSPICIOUS_STATUS_TEXT =
  /\b(?:pending|failed|failure|declined|reversed|processing|unsuccessful|cancelled|canceled|expired)\b/i;

export type VerificationInput = {
  expectedDealTotalKobo: number;
  alert: ParsedAlert | null;
  screenshot: ScreenshotExtraction | null;
  usedReferencesByOtherDeals?: ReadonlySet<string> | ReadonlyArray<string>;
  existingAlertDealId?: string | null;
  currentDealId?: string | null;
  timeWindowHours?: number;
  exifFlags?: ReadonlyArray<string>;
};

export function normalizeCurrency(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  if (cleaned === "₦" || cleaned === "N" || cleaned === "NAIRA" || cleaned === "NGN") {
    return "NGN";
  }
  return cleaned || null;
}

export function normalizeReference(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.toUpperCase().replace(/[\s\-_/]+/g, "").trim();
  return cleaned.length > 0 ? cleaned : null;
}

function formatKobo(kobo: number): string {
  const isNegative = kobo < 0;
  const abs = Math.abs(Math.trunc(kobo));
  const naira = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${isNegative ? "-" : ""}₦${naira.toLocaleString("en-NG")}.${frac}`;
}

function collectExtraSignals(input: VerificationInput): ExtraSignal[] {
  const signals: ExtraSignal[] = [];

  if (input.screenshot?.visual_anomalies) {
    for (const anomaly of input.screenshot.visual_anomalies) {
      const trimmed = anomaly.trim();
      if (!trimmed) continue;
      signals.push({
        code: "VISION_ANOMALY",
        source: "vision",
        message: trimmed,
      });
    }
  }

  if (input.exifFlags) {
    for (const flag of input.exifFlags) {
      const trimmed = flag.trim();
      if (!trimmed) continue;
      signals.push({
        code: "EXIF_FLAG",
        source: "exif",
        message: trimmed,
      });
    }
  }

  if (
    input.screenshot?.status_text &&
    SUSPICIOUS_STATUS_TEXT.test(input.screenshot.status_text)
  ) {
    signals.push({
      code: "SCREENSHOT_STATUS_WARNING",
      source: "status_text",
      message: `Screenshot status text reads "${input.screenshot.status_text}".`,
    });
  }

  if (input.alert?.experimental) {
    signals.push({
      code: "EXPERIMENTAL_PARSER",
      source: "metadata",
      message:
        "This alert parser is experimental (not yet validated on real bank samples). Double-check parsed fields against the raw alert text.",
    });
  }

  return signals;
}

function buildNormalizedRefSet(
  refs: ReadonlySet<string> | ReadonlyArray<string> | undefined,
): Set<string> {
  const set = new Set<string>();
  if (!refs) return set;
  for (const ref of refs) {
    const norm = normalizeReference(ref);
    if (norm) set.add(norm);
  }
  return set;
}

/**
 * Deterministic payment verification engine.
 * Pure code (zero AI/network calls).
 * Extra signals (vision anomalies, EXIF flags, status text notes) NEVER cause
 * a SUSPICIOUS verdict on their own.
 */
export function verifyPayment(input: VerificationInput): VerificationResult {
  const reasons: VerificationReason[] = [];
  const extraSignals = collectExtraSignals(input);
  const windowHours =
    input.timeWindowHours && input.timeWindowHours > 0
      ? input.timeWindowHours
      : DEFAULT_TIME_WINDOW_HOURS;

  const checks: VerificationChecks = {
    hasAlert: input.alert !== null,
    isCredit: input.alert?.direction === "credit",
    amountMatchesDealTotal: null,
    amountMatchesScreenshot: null,
    senderNameStatus: "unavailable",
    senderNameScore: null,
    referenceMatches: null,
    withinTimeWindow: null,
    timeDiffMinutes: null,
    isDuplicate: false,
  };

  if (!Number.isSafeInteger(input.expectedDealTotalKobo) || input.expectedDealTotalKobo <= 0) {
    throw new Error("expectedDealTotalKobo must be a positive safe integer.");
  }

  // Rule 1: No bank alert pasted/matched yet.
  if (!input.alert) {
    reasons.push({
      code: "ALERT_NOT_FOUND",
      field: "alert",
      severity: "info",
      message:
        "No matching bank alert pasted yet. Bank alerts can be delayed — wait a moment or check your bank app before trying again.",
    });

    return {
      verdict: "NOT_FOUND_YET",
      reasons,
      extraSignals,
      checks,
      disclaimer: VERIFICATION_DISCLAIMER,
    };
  }

  const alert = input.alert;

  // Rule 2: Only credit alerts count. Debit alerts are hard SUSPICIOUS.
  if (alert.direction !== "credit") {
    reasons.push({
      code: "DEBIT_ALERT",
      field: "direction",
      severity: "mismatch",
      message:
        "The pasted alert is a DEBIT alert (money leaving an account), not a credit alert.",
    });
  } else {
    reasons.push({
      code: "CREDIT_ALERT",
      field: "direction",
      severity: "ok",
      message: "Pasted alert is a credit alert.",
    });
  }

  // Rule 3: Currency check (NGN expected).
  const alertCurrency = normalizeCurrency(alert.currency);
  const screenshotCurrency = normalizeCurrency(input.screenshot?.currency);
  if (alertCurrency !== "NGN") {
    reasons.push({
      code: "CURRENCY_MISMATCH",
      field: "currency",
      severity: "mismatch",
      message: `Expected NGN alert, but alert currency is ${alert.currency}.`,
    });
  } else if (screenshotCurrency && screenshotCurrency !== alertCurrency) {
    reasons.push({
      code: "CURRENCY_MISMATCH",
      field: "currency",
      severity: "mismatch",
      message: `Currency mismatch: alert is ${alertCurrency}, screenshot shows ${screenshotCurrency}.`,
    });
  }

  // Rule 4: Duplicate alert / reference reuse across another deal for this seller.
  const usedRefSet = buildNormalizedRefSet(input.usedReferencesByOtherDeals);
  const normAlertRef = normalizeReference(alert.reference);
  const isRefReused = normAlertRef !== null && usedRefSet.has(normAlertRef);
  const isAlertRowReused =
    Boolean(input.existingAlertDealId) &&
    Boolean(input.currentDealId) &&
    input.existingAlertDealId !== input.currentDealId;

  if (isRefReused || isAlertRowReused) {
    checks.isDuplicate = true;
    reasons.push({
      code: "DUPLICATE_ALERT",
      field: "duplicate",
      severity: "mismatch",
      message: isRefReused
        ? `Duplicate alert reference "${alert.reference}" was already used on another deal.`
        : "This bank alert has already been linked to another deal.",
    });
  }

  // Rule 5: Exact integer kobo comparison against expected deal total.
  if (alert.amount === input.expectedDealTotalKobo) {
    checks.amountMatchesDealTotal = true;
    reasons.push({
      code: "AMOUNT_DEAL_MATCH",
      field: "deal_total",
      severity: "ok",
      message: `Alert amount (${formatKobo(alert.amount)}) matches the deal total exactly.`,
    });
  } else {
    checks.amountMatchesDealTotal = false;
    reasons.push({
      code: "AMOUNT_DEAL_MISMATCH",
      field: "deal_total",
      severity: "mismatch",
      message: `Amount mismatch: deal total is ${formatKobo(input.expectedDealTotalKobo)}, but alert shows ${formatKobo(alert.amount)}.`,
    });
  }

  // Rule 6: Exact integer kobo comparison between alert and screenshot (when visible).
  const screenshotAmount = input.screenshot?.amount ?? null;
  if (screenshotAmount !== null) {
    if (alert.amount === screenshotAmount) {
      checks.amountMatchesScreenshot = true;
      reasons.push({
        code: "AMOUNT_SCREENSHOT_MATCH",
        field: "amount",
        severity: "ok",
        message: `Screenshot amount (${formatKobo(screenshotAmount)}) matches alert amount.`,
      });
    } else {
      checks.amountMatchesScreenshot = false;
      reasons.push({
        code: "AMOUNT_SCREENSHOT_MISMATCH",
        field: "amount",
        severity: "mismatch",
        message: `Amount mismatch: alert shows ${formatKobo(alert.amount)}, but screenshot shows ${formatKobo(screenshotAmount)}.`,
      });
    }
  } else if (input.screenshot) {
    reasons.push({
      code: "SCREENSHOT_AMOUNT_MISSING",
      field: "amount",
      severity: "warning",
      message: "Could not read an amount from the screenshot; relying on the bank alert amount.",
    });
  }

  // Rule 7: Sender name comparison (order-insensitive, initial-aware, fuzzy).
  const nameResult = compareSenderNames(
    alert.senderName,
    input.screenshot?.sender_name,
  );
  checks.senderNameStatus = nameResult.status;
  checks.senderNameScore = nameResult.score;

  if (nameResult.status === "match") {
    reasons.push({
      code: "SENDER_NAME_MATCH",
      field: "sender_name",
      severity: "ok",
      message: nameResult.message,
    });
  } else if (nameResult.status === "partial") {
    reasons.push({
      code: "SENDER_NAME_PARTIAL",
      field: "sender_name",
      severity: "warning",
      message: nameResult.message,
    });
  } else if (nameResult.status === "mismatch") {
    reasons.push({
      code: "SENDER_NAME_MISMATCH",
      field: "sender_name",
      severity: "mismatch",
      message: nameResult.message,
    });
  } else {
    reasons.push({
      code: "SENDER_NAME_MISSING",
      field: "sender_name",
      severity: "info",
      message: nameResult.message,
    });
  }

  // Rule 8: Reference / session ID match when both exist.
  const normShotRef = normalizeReference(input.screenshot?.reference_or_session_id);
  if (normAlertRef && normShotRef) {
    if (normAlertRef === normShotRef) {
      checks.referenceMatches = true;
      reasons.push({
        code: "REFERENCE_MATCH",
        field: "reference",
        severity: "ok",
        message: `Reference matches (${alert.reference}).`,
      });
    } else {
      checks.referenceMatches = false;
      reasons.push({
        code: "REFERENCE_MISMATCH",
        field: "reference",
        severity: "mismatch",
        message: `Reference mismatch: alert shows "${alert.reference}", while screenshot shows "${input.screenshot?.reference_or_session_id}".`,
      });
    }
  } else {
    reasons.push({
      code: "REFERENCE_MISSING",
      field: "reference",
      severity: "info",
      message:
        "Reference/session ID not present on both alert and screenshot; skipped reference equality check.",
    });
  }

  // Rule 9: Timestamp proximity within configurable window (default 24h).
  const alertMs = alert.timestamp ? Date.parse(alert.timestamp) : Number.NaN;
  const shotMs = input.screenshot?.timestamp
    ? Date.parse(input.screenshot.timestamp)
    : Number.NaN;

  if (!Number.isNaN(alertMs) && !Number.isNaN(shotMs)) {
    const diffMs = Math.abs(alertMs - shotMs);
    const diffMinutes = Math.round(diffMs / 60_000);
    checks.timeDiffMinutes = diffMinutes;
    if (diffMs <= windowHours * 3_600_000) {
      checks.withinTimeWindow = true;
      reasons.push({
        code: "TIMESTAMP_IN_WINDOW",
        field: "timestamp",
        severity: "ok",
        message: `Alert and screenshot timestamps are ${diffMinutes} min apart (within ${windowHours}h window).`,
      });
    } else {
      checks.withinTimeWindow = false;
      const diffHours = Math.round((diffMs / 3_600_000) * 10) / 10;
      reasons.push({
        code: "TIMESTAMP_OUT_OF_WINDOW",
        field: "timestamp",
        severity: "mismatch",
        message: `Timestamp mismatch: alert and screenshot are ${diffHours}h apart (exceeds ${windowHours}h window).`,
      });
    }
  } else {
    reasons.push({
      code: "TIMESTAMP_MISSING",
      field: "timestamp",
      severity: "info",
      message:
        "Timestamp missing on alert or screenshot; skipped time-window check.",
    });
  }

  const hasHardMismatch = reasons.some((reason) => reason.severity === "mismatch");
  return {
    verdict: hasHardMismatch ? "SUSPICIOUS" : "VERIFIED",
    reasons,
    extraSignals,
    checks,
    disclaimer: VERIFICATION_DISCLAIMER,
  };
}
