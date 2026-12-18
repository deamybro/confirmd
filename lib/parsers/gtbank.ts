import type { AlertParserModule, ParsedAlert } from "./types";
import { buildParsedAlert } from "./utils";

/**
 * EXPERIMENTAL: Built without real redacted GTBank SMS/email samples.
 * Patterns are best-effort tolerant regexes and MUST be validated against
 * real GTBank alerts before relying on them in production.
 */
export const BANK_MATURITY = "experimental" as const;

const GTBANK_IDENTITY =
  /\b(?:gtbank|gt\s*bank|gtworld|gtco|guaranty\s+trust(?:\s+bank)?|geans|gtb)\b/i;

export function matches(text: string): boolean {
  return GTBANK_IDENTITY.test(text);
}

export function parse(text: string): ParsedAlert | null {
  return buildParsedAlert({
    text,
    bank: "gtbank",
    experimental: true,
    bankRecognized: matches(text),
    amountPatterns: [
      /\bamt\s*[:=-]\s*(?:ngn|₦|n)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i,
    ],
    senderPatterns: [
      /\bdesc\s*[:=-]\s*(?:[a-z0-9/ -]*?\bfrom\s+)([^\n;|]{2,80})/i,
      /\bfrom\s+([^\n;|]{2,80}?)(?:\s+(?:to|ref|on|bal|avail)\b|$)/i,
    ],
    referencePatterns: [
      /\b(?:session\s*id|ref(?:erence)?)\s*[:=#-]?\s*([a-z0-9][a-z0-9/_-]{5,48})/i,
    ],
  });
}

export const gtbankParser: AlertParserModule = {
  bank: "gtbank",
  displayName: "GTBank",
  maturity: BANK_MATURITY,
  matches,
  parse,
};
