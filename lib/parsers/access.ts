import type { AlertParserModule, ParsedAlert } from "./types";
import { buildParsedAlert } from "./utils";

/**
 * EXPERIMENTAL: Built without real redacted Access Bank SMS/email samples.
 * Patterns are best-effort tolerant regexes and MUST be validated against
 * real Access Bank alerts before relying on them in production.
 */
export const BANK_MATURITY = "experimental" as const;

// Guarded so prose like "no access to account" does not match Access Bank.
const ACCESS_IDENTITY =
  /\b(?:access\s*bank|accessbank|accessmore|access\s*alert|access\s+mobile|diamond\s*bank)\b|(?:from|via|@)\s*access\b/i;

export function matches(text: string): boolean {
  return ACCESS_IDENTITY.test(text);
}

export function parse(text: string): ParsedAlert | null {
  return buildParsedAlert({
    text,
    bank: "access",
    experimental: true,
    bankRecognized: matches(text),
    amountPatterns: [
      /\b(?:amt|amount)\s*[:=-]\s*(?:ngn|₦|n)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i,
    ],
    senderPatterns: [
      /\b(?:from|sender)\s*[:=-]?\s*([^\n;|]{2,80}?)(?:\s+(?:to|ref|session|desc|date|bal)\b|$)/i,
    ],
    referencePatterns: [
      /\b(?:txn\s*ref|session\s*id|ref(?:erence)?)\s*[:=#-]?\s*([a-z0-9][a-z0-9/_-]{5,48})/i,
    ],
  });
}

export const accessParser: AlertParserModule = {
  bank: "access",
  displayName: "Access Bank",
  maturity: BANK_MATURITY,
  matches,
  parse,
};
