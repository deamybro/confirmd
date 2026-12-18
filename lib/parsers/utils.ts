import type { AlertDirection, BankId, ParsedAlert } from "./types";

const MAX_SAFE_NAIRA_WHOLE = Math.floor(Number.MAX_SAFE_INTEGER / 100);

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const STOP_WORDS_BEFORE_AMOUNT =
  /\b(?:avail(?:able)?\s*bal(?:ance)?|current\s*bal(?:ance)?|ledger\s*bal(?:ance)?|cleared\s*bal(?:ance)?|book\s*bal(?:ance)?|new\s*bal(?:ance)?|bal(?:ance)?|fees?|charges?|vat|commission|stamp\s*duty)\s*[:=-]?\s*$/i;

const SENDER_STOP_WORDS = new Set([
  "transfer",
  "self",
  "alert",
  "account",
  "acct",
  "payment",
  "nip",
  "unknown",
  "bank",
  "gtbank",
  "access",
  "zenith",
  "opay",
  "moniepoint",
  "credit",
  "debit",
  "reversal",
  "mobile",
  "ussd",
  "pos",
  "web",
  "atm",
]);

export function normalizeWhitespace(raw: string): string {
  return raw
    .replace(/\u00a0/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/**
 * Converts a formatted decimal amount string (e.g. "5,000.55" or "5000")
 * into integer kobo using pure string arithmetic (no floating-point rounding drift).
 */
export function parseDecimalToKobo(rawAmount: string): number | null {
  const cleaned = rawAmount.replace(/,/g, "").trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match || !match[1]) return null;

  const whole = Number.parseInt(match[1], 10);
  if (!Number.isSafeInteger(whole) || whole < 0 || whole > MAX_SAFE_NAIRA_WHOLE) {
    return null;
  }

  const fracRaw = match[2] ?? "";
  const fracPadded = (fracRaw + "00").slice(0, 2);
  const frac = Number.parseInt(fracPadded, 10);
  const kobo = whole * 100 + frac;

  if (!Number.isSafeInteger(kobo) || kobo <= 0) return null;
  return kobo;
}

export type AmountResult = {
  amount: number;
  currency: string;
  explicitlyLabeled: boolean;
};

/**
 * Extracts transaction amount (never balance/fee/VAT) in integer kobo.
 */
export function extractAmountKobo(
  text: string,
  extraLabeledPatterns: RegExp[] = [],
): AmountResult | null {
  // 1. Bank-specific labeled amount patterns first (highest precision).
  for (const pattern of extraLabeledPatterns) {
    const match = pattern.exec(text);
    if (match?.[1]) {
      const kobo = parseDecimalToKobo(match[1]);
      if (kobo !== null) {
        return { amount: kobo, currency: "NGN", explicitlyLabeled: true };
      }
    }
  }

  // 2. Generic explicitly labeled amount: "Amt: NGN 5,000.00", "Amount: ₦5,000"
  const labeledPattern =
    /\b(?:amt|amount|amount\s+received|amount\s+sent|value|sum)\s*[:=-]?\s*(?:(ngn|naira|₦)|(?<![a-z])n)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi;

  for (const match of text.matchAll(labeledPattern)) {
    const rawNum = match[2];
    if (!rawNum) continue;
    const prefixStart = Math.max(0, (match.index ?? 0) - 24);
    const before = text.slice(prefixStart, match.index ?? 0);
    if (STOP_WORDS_BEFORE_AMOUNT.test(before)) continue;
    const kobo = parseDecimalToKobo(rawNum);
    if (kobo !== null) {
      return { amount: kobo, currency: "NGN", explicitlyLabeled: true };
    }
  }

  // 3. Currency-prefixed amounts, explicitly skipping balances/fees/VAT.
  const currencyPrefixPattern =
    /(?:^|[\s:(\[-])(ngn|₦|n)\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![a-z0-9])/gi;

  for (const match of text.matchAll(currencyPrefixPattern)) {
    const rawSymbol = match[1]?.toUpperCase();
    const rawNum = match[2];
    if (!rawSymbol || !rawNum) continue;

    // Require "N" amounts to look like money (comma, decimal, or at least 2 digits)
    // to avoid false hits like "N1" or "N2" codes.
    const digitsOnly = rawNum.replace(/[^\d]/g, "");
    if (rawSymbol === "N" && digitsOnly.length < 2 && !rawNum.includes(".")) {
      continue;
    }

    const matchStart = match.index ?? 0;
    const prefixBefore = text.slice(Math.max(0, matchStart - 32), matchStart);
    if (STOP_WORDS_BEFORE_AMOUNT.test(prefixBefore)) continue;

    // Also guard when stop word ends inside the matched separator char (e.g. "Bal:NGN 5,000").
    const leadingSep = match[0].slice(0, match[0].search(/[ngn₦]/i));
    const extendedBefore = prefixBefore + leadingSep;
    if (STOP_WORDS_BEFORE_AMOUNT.test(extendedBefore)) continue;

    const kobo = parseDecimalToKobo(rawNum);
    if (kobo !== null) {
      return { amount: kobo, currency: "NGN", explicitlyLabeled: false };
    }
  }

  // 4. Currency-suffixed amounts: "5,000.00 NGN" or "5,000 naira"
  const currencySuffixPattern =
    /(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(ngn|naira)\b/gi;

  for (const match of text.matchAll(currencySuffixPattern)) {
    const rawNum = match[1];
    if (!rawNum) continue;
    const matchStart = match.index ?? 0;
    const before = text.slice(Math.max(0, matchStart - 32), matchStart);
    if (STOP_WORDS_BEFORE_AMOUNT.test(before)) continue;
    const kobo = parseDecimalToKobo(rawNum);
    if (kobo !== null) {
      return { amount: kobo, currency: "NGN", explicitlyLabeled: false };
    }
  }

  return null;
}

export type DirectionResult = {
  direction: AlertDirection;
  explicit: boolean;
};

/**
 * Determines whether an alert is credit or debit.
 * Returns null if missing or genuinely ambiguous (never silently guesses "credit").
 */
export function extractDirection(text: string): DirectionResult | null {
  // High-confidence header / alert-type phrases first.
  const strongCreditHeader =
    /\b(?:credit\s+alert|txn\s*[:=-]?\s*credit|type\s*[:=-]?\s*credit|transaction\s+type\s*[:=-]?\s*credit|money\s+received|payment\s+received|inward\s+transfer\s+credit)\b/i;
  const strongDebitHeader =
    /\b(?:debit\s+alert|txn\s*[:=-]?\s*debit|type\s*[:=-]?\s*debit|transaction\s+type\s*[:=-]?\s*debit|transfer\s+successful\s+from\s+your|you\s+sent|payment\s+sent)\b/i;

  const hasStrongCredit = strongCreditHeader.test(text);
  const hasStrongDebit = strongDebitHeader.test(text);

  if (hasStrongCredit && !hasStrongDebit) {
    return { direction: "credit", explicit: true };
  }
  if (hasStrongDebit && !hasStrongCredit) {
    return { direction: "debit", explicit: true };
  }
  if (hasStrongCredit && hasStrongDebit) {
    return null;
  }

  // General credit/debit keywords.
  const creditWord =
    /\b(?:credited|credit|received|deposit(?:ed)?|inflow|cr)(?:\.|\b)/i;
  const debitWord =
    /\b(?:debited|debit|withdrawn|withdrawal|sent|outflow|purchase|pos\s+purchase|dr)(?:\.|\b)/i;

  const hasCredit = creditWord.test(text);
  const hasDebit = debitWord.test(text);

  if (hasCredit && !hasDebit) {
    return { direction: "credit", explicit: true };
  }
  if (hasDebit && !hasCredit) {
    return { direction: "debit", explicit: true };
  }

  // Mixed words (e.g. "You received N5,000... transfer sent via app"):
  // check whichever occurs in the "Amt ... CR/DR" position first.
  const crDrToken = /\b(?:acct|account|amt|amount|ngn|₦)\b[^\n]{0,40}\b(cr|dr)\.?\b/i.exec(text);
  if (crDrToken?.[1]) {
    return {
      direction: crDrToken[1].toLowerCase() === "cr" ? "credit" : "debit",
      explicit: true,
    };
  }

  return null;
}

/**
 * Extracts a reference / session ID using tolerant labels.
 */
export function extractReference(
  text: string,
  extraPatterns: RegExp[] = [],
): string | null {
  const patterns = [
    ...extraPatterns,
    /\b(?:nip\s*session\s*id|session\s*id|sessionid|session\s*no)\s*[:=#-]?\s*([a-z0-9][a-z0-9/_-]{5,48})/i,
    /\b(?:transaction\s*ref(?:erence)?|txn\s*ref(?:erence)?|trans(?:action)?\s*id|txn\s*id|order\s*(?:no|id|number)|ref(?:erence)?\s*(?:no|id|number)?)\s*[:=#-]?\s*([a-z0-9][a-z0-9/_-]{5,48})/i,
    /\b(?:trn|rrn)\s*[:=#-]?\s*([a-z0-9][a-z0-9/_-]{5,48})/i,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(text);
    const candidate = match?.[1]?.replace(/[.,;:)]+$/, "").trim();
    if (candidate && candidate.length >= 6 && /\d/.test(candidate)) {
      return candidate;
    }
  }

  return null;
}

function cleanSenderCandidate(raw: string): string | null {
  let cleaned = raw
    .replace(/[\r\n]+/g, " ")
    // Strip trailing bank/channel suffixes or subsequent field labels
    .replace(
      /\s+(?:to|via|on|at|date|time|ref|reference|txn|session|bal|balance|avail|available|ledger|desc|description|narration|remark|remarks|remarks?:|status|acct|account|for|using|with)\b.*$/i,
      "",
    )
    // Strip trailing slashed bank routing suffixes like "/OPAY", "/GTB", "/0123456789"
    .replace(/\s*\/\s*(?:[a-z]{2,15}|\d{4,}|\*+\d+).*$/i, "")
    // Strip trailing phone/account masks
    .replace(/\s+(?:\*+\d{2,}|\d{6,}).*$/, "")
    .replace(/^[^a-zA-Z]+/, "")
    .replace(/[^a-zA-Z.']+$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  // Strip trailing sentence punctuation "." unless it ends a single-letter initial (e.g. "A.").
  if (cleaned.endsWith(".") && !/(?:^|\s)[A-Za-z]\.$/.test(cleaned)) {
    cleaned = cleaned.replace(/\.+$/, "").trim();
  }

  // Remove trailing single-word noise like "bank" after stripping slash
  cleaned = cleaned.replace(/\s+(?:plc|ltd|limited)$/i, "").trim();

  if (cleaned.length < 2 || cleaned.length > 64) return null;
  if (!/[a-zA-Z]{2,}/.test(cleaned)) return null;

  const lowerTokens = cleaned.toLowerCase().split(/\s+/);
  if (lowerTokens.every((t) => SENDER_STOP_WORDS.has(t))) return null;

  return cleaned;
}

/**
 * Extracts sender name from tolerant Nigerian bank alert patterns.
 */
export function extractSenderName(
  text: string,
  extraPatterns: RegExp[] = [],
): string | null {
  const patterns = [
    ...extraPatterns,
    /\bsender(?:\s+name)?\s*[:=-]\s*([^\n;|]{2,80})/i,
    /\bpaid\s+by\s*[:=-]?\s*([^\n;|]{2,80})/i,
    /\b(?:transfer|nip|fip|inward\s+transfer|payment|received)\s+from\s+([^\n;|]{2,80})/i,
    /\bfrom\s*[:=-]?\s+([a-z][a-z .'-]{1,70})/i,
    /\bdesc(?:ription)?\s*[:=-]\s*[^\n;|]{0,40}?\bfrom\s+([^\n;|]{2,80})/i,
    /\bby\s+([a-z][a-z .'-]{2,60})/i,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (!match?.[1]) continue;
    const candidate = cleanSenderCandidate(match[1]);
    if (candidate) return candidate;
  }

  return null;
}

function buildValidatedIsoUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  tzOffsetMinutes: number,
): string | null {
  if (year < 2000 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  if (hour < 0 || hour > 23) return null;
  if (minute < 0 || minute > 59) return null;
  if (second < 0 || second > 59) return null;

  // Validate real calendar date (e.g. rejects Feb 31 or Apr 31).
  const checkDate = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  const utcMs = checkDate.getTime() - tzOffsetMinutes * 60_000;
  return new Date(utcMs).toISOString();
}

function applyMeridiem(hour: number, meridiem?: string): number | null {
  if (!meridiem) return hour;
  if (hour < 1 || hour > 12) return null;
  const lower = meridiem.toLowerCase();
  if (lower === "am") return hour === 12 ? 0 : hour;
  if (lower === "pm") return hour === 12 ? 12 : hour + 12;
  return null;
}

function parseTimezoneOffsetMinutes(tz?: string): number {
  // Default to West Africa Time (Nigeria, WAT = UTC+01:00, no DST).
  if (!tz) return 60;
  const norm = tz.trim().toUpperCase();
  if (norm === "Z" || norm === "UTC" || norm === "GMT") return 0;
  if (norm === "WAT") return 60;
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(norm);
  if (!match || !match[1] || !match[2] || !match[3]) return 60;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number.parseInt(match[2], 10) * 60 + Number.parseInt(match[3], 10));
}

function expandYear(rawYear: string): number {
  const num = Number.parseInt(rawYear, 10);
  if (rawYear.length === 2) return 2000 + num;
  return num;
}

/**
 * Parses common Nigerian SMS/email date/time formats into ISO-8601 UTC.
 * Naive local timestamps are interpreted as WAT (+01:00).
 */
export function extractTimestamp(text: string): string | null {
  // 1. ISO date/time: 2026-12-18 14:30:05 or 2026-12-18T14:30:00Z / +01:00
  const isoMatch =
    /\b(\d{4})-(\d{2})-(\d{2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?\s*(Z|WAT|UTC|GMT|[+-]\d{2}:?\d{2})?)?\b/i.exec(
      text,
    );
  if (isoMatch && isoMatch[1] && isoMatch[2] && isoMatch[3]) {
    const rawHour = isoMatch[4] ? Number.parseInt(isoMatch[4], 10) : 0;
    const hour = applyMeridiem(rawHour, isoMatch[7]);
    if (hour !== null) {
      const iso = buildValidatedIsoUtc(
        Number.parseInt(isoMatch[1], 10),
        Number.parseInt(isoMatch[2], 10),
        Number.parseInt(isoMatch[3], 10),
        hour,
        isoMatch[5] ? Number.parseInt(isoMatch[5], 10) : 0,
        isoMatch[6] ? Number.parseInt(isoMatch[6], 10) : 0,
        parseTimezoneOffsetMinutes(isoMatch[8]),
      );
      if (iso) return iso;
    }
  }

  // 2. Day-MonthName-Year: 18 Dec 2026 14:30:00 / 18-Dec-2026 02:35 PM
  const dmyNameMatch =
    /\b(\d{1,2})[\s/-](jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december),?[\s/-]+(\d{2}|\d{4})(?:[\s,]+(?:at\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?\s*(WAT|UTC|GMT|[+-]\d{2}:?\d{2})?)?\b/i.exec(
      text,
    );
  if (dmyNameMatch && dmyNameMatch[1] && dmyNameMatch[2] && dmyNameMatch[3]) {
    const month = MONTH_MAP[dmyNameMatch[2].toLowerCase()];
    const rawHour = dmyNameMatch[4] ? Number.parseInt(dmyNameMatch[4], 10) : 0;
    const hour = applyMeridiem(rawHour, dmyNameMatch[7]);
    if (month && hour !== null) {
      const iso = buildValidatedIsoUtc(
        expandYear(dmyNameMatch[3]),
        month,
        Number.parseInt(dmyNameMatch[1], 10),
        hour,
        dmyNameMatch[5] ? Number.parseInt(dmyNameMatch[5], 10) : 0,
        dmyNameMatch[6] ? Number.parseInt(dmyNameMatch[6], 10) : 0,
        parseTimezoneOffsetMinutes(dmyNameMatch[8]),
      );
      if (iso) return iso;
    }
  }

  // 3. MonthName Day, Year: Dec 18, 2026 2:30 PM
  const mdyNameMatch =
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)\s+(\d{1,2}),?\s+(\d{2}|\d{4})(?:[\s,]+(?:at\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?\s*(WAT|UTC|GMT|[+-]\d{2}:?\d{2})?)?\b/i.exec(
      text,
    );
  if (mdyNameMatch && mdyNameMatch[1] && mdyNameMatch[2] && mdyNameMatch[3]) {
    const month = MONTH_MAP[mdyNameMatch[1].toLowerCase()];
    const rawHour = mdyNameMatch[4] ? Number.parseInt(mdyNameMatch[4], 10) : 0;
    const hour = applyMeridiem(rawHour, mdyNameMatch[7]);
    if (month && hour !== null) {
      const iso = buildValidatedIsoUtc(
        expandYear(mdyNameMatch[3]),
        month,
        Number.parseInt(mdyNameMatch[2], 10),
        hour,
        mdyNameMatch[5] ? Number.parseInt(mdyNameMatch[5], 10) : 0,
        mdyNameMatch[6] ? Number.parseInt(mdyNameMatch[6], 10) : 0,
        parseTimezoneOffsetMinutes(mdyNameMatch[8]),
      );
      if (iso) return iso;
    }
  }

  // 4. Day-first numeric (Nigeria standard): 18/12/2026 14:30 / 18-12-26 2:30pm
  const dmyNumMatch =
    /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})(?:[\s,]+(?:at\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?\s*(WAT|UTC|GMT|[+-]\d{2}:?\d{2})?)?\b/i.exec(
      text,
    );
  if (dmyNumMatch && dmyNumMatch[1] && dmyNumMatch[2] && dmyNumMatch[3]) {
    const day = Number.parseInt(dmyNumMatch[1], 10);
    const month = Number.parseInt(dmyNumMatch[2], 10);
    const rawHour = dmyNumMatch[4] ? Number.parseInt(dmyNumMatch[4], 10) : 0;
    const hour = applyMeridiem(rawHour, dmyNumMatch[7]);
    if (hour !== null) {
      const iso = buildValidatedIsoUtc(
        expandYear(dmyNumMatch[3]),
        month,
        day,
        hour,
        dmyNumMatch[5] ? Number.parseInt(dmyNumMatch[5], 10) : 0,
        dmyNumMatch[6] ? Number.parseInt(dmyNumMatch[6], 10) : 0,
        parseTimezoneOffsetMinutes(dmyNumMatch[8]),
      );
      if (iso) return iso;
    }
  }

  return null;
}

export function computeConfidence(params: {
  bankRecognized: boolean;
  explicitlyLabeledAmount: boolean;
  senderFound: boolean;
  referenceFound: boolean;
  timestampFound: boolean;
  experimental: boolean;
}): number {
  let score = 0.25; // baseline for valid amount + clear direction
  if (params.bankRecognized) score += 0.15;
  if (params.explicitlyLabeledAmount) score += 0.15;
  if (params.senderFound) score += 0.15;
  if (params.referenceFound) score += 0.15;
  if (params.timestampFound) score += 0.1;

  // Cap confidence honestly when parser has not been validated against real samples.
  const cap = params.experimental ? (params.bankRecognized ? 0.85 : 0.65) : 0.99;
  return Math.round(Math.min(score, cap) * 100) / 100;
}

export function buildParsedAlert(params: {
  text: string;
  bank: BankId;
  experimental: boolean;
  bankRecognized: boolean;
  amountPatterns?: RegExp[];
  senderPatterns?: RegExp[];
  referencePatterns?: RegExp[];
}): ParsedAlert | null {
  const normalized = normalizeWhitespace(params.text);
  if (!normalized) return null;

  const directionResult = extractDirection(normalized);
  if (!directionResult) return null;

  const amountResult = extractAmountKobo(normalized, params.amountPatterns);
  if (!amountResult) return null;

  const senderName = extractSenderName(normalized, params.senderPatterns);
  const reference = extractReference(normalized, params.referencePatterns);
  const timestamp = extractTimestamp(normalized);

  const confidence = computeConfidence({
    bankRecognized: params.bankRecognized,
    explicitlyLabeledAmount: amountResult.explicitlyLabeled,
    senderFound: senderName !== null,
    referenceFound: reference !== null,
    timestampFound: timestamp !== null,
    experimental: params.experimental,
  });

  return {
    amount: amountResult.amount,
    currency: amountResult.currency,
    senderName,
    bank: params.bank,
    reference,
    timestamp,
    direction: directionResult.direction,
    confidence,
    experimental: params.experimental,
  };
}
