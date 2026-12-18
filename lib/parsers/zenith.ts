import type { AlertParserModule, ParsedAlert } from "./types";
import { buildParsedAlert } from "./utils";

/**
 * EXPERIMENTAL: Built without real redacted Zenith Bank SMS/email samples.
 * Patterns are best-effort tolerant regexes and MUST be validated against
 * real Zenith Bank alerts before relying on them in production.
 */
export const BANK_MATURITY = "experimental" as const;

const ZENITH_IDENTITY =
  /\b(?:zenith\s*bank|zenithbank|zenith|eazybanking|eaaz)\b/i;

export function matches(text: string): boolean {
  return ZENITH_IDENTITY.test(text);
}

export function parse(text: string): ParsedAlert | null {
  return buildParsedAlert({
    text,
    bank: "zenith",
    experimental: true,
    bankRecognized: matches(text),
    amountPatterns: [
      /\b(?:amt|amount)\s*[:=-]\s*(?:ngn|₦|n)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i,
    ],
    senderPatterns: [
      /\b(?:from|by|sender)\s*[:=-]?\s*([^\n;|]{2,80}?)(?:\s+(?:to|ref|on|date|bal|avail)\b|$)/i,
    ],
    referencePatterns: [
      /\b(?:ref|reference|session\s*id|trn)\s*[:=#-]?\s*([a-z0-9][a-z0-9/_-]{5,48})/i,
    ],
  });
}

export const zenithParser: AlertParserModule = {
  bank: "zenith",
  displayName: "Zenith Bank",
  maturity: BANK_MATURITY,
  matches,
  parse,
};
