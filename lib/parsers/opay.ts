import type { AlertParserModule, ParsedAlert } from "./types";
import { buildParsedAlert } from "./utils";

/**
 * EXPERIMENTAL: Built without real redacted OPay SMS/email samples.
 * Patterns are best-effort tolerant regexes and MUST be validated against
 * real OPay alerts before relying on them in production.
 */
export const BANK_MATURITY = "experimental" as const;

const OPAY_IDENTITY = /\b(?:opay|o-pay|opay\s+digital|paycom)\b/i;

export function matches(text: string): boolean {
  return OPAY_IDENTITY.test(text);
}

export function parse(text: string): ParsedAlert | null {
  return buildParsedAlert({
    text,
    bank: "opay",
    experimental: true,
    bankRecognized: matches(text),
    amountPatterns: [
      /\b(?:you\s+have\s+received|received|amount)\s*[:=-]?\s*(?:ngn|₦|n)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i,
    ],
    senderPatterns: [
      /\b(?:sender(?:\s+name)?|from)\s*[:=-]?\s*([^\n;|]{2,80}?)(?:\s+(?:on|date|time|ref|order|session|bal)\b|$)/i,
    ],
    referencePatterns: [
      /\b(?:order\s*(?:no|id|number)|session\s*id|transaction\s*no|ref(?:erence)?)\s*[:=#-]?\s*([a-z0-9][a-z0-9/_-]{5,48})/i,
    ],
  });
}

export const opayParser: AlertParserModule = {
  bank: "opay",
  displayName: "OPay",
  maturity: BANK_MATURITY,
  matches,
  parse,
};
