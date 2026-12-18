import type { AlertParserModule, ParsedAlert } from "./types";
import { buildParsedAlert } from "./utils";

/**
 * EXPERIMENTAL: Built without real redacted Moniepoint SMS/email samples.
 * Patterns are best-effort tolerant regexes and MUST be validated against
 * real Moniepoint alerts before relying on them in production.
 */
export const BANK_MATURITY = "experimental" as const;

const MONIEPOINT_IDENTITY = /\b(?:moniepoint|monie\s*point|teamapt)\b/i;

export function matches(text: string): boolean {
  return MONIEPOINT_IDENTITY.test(text);
}

export function parse(text: string): ParsedAlert | null {
  return buildParsedAlert({
    text,
    bank: "moniepoint",
    experimental: true,
    bankRecognized: matches(text),
    amountPatterns: [
      /\b(?:amount(?:\s+received)?|amt|credited\s+with)\s*[:=-]?\s*(?:ngn|₦|n)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i,
    ],
    senderPatterns: [
      /\b(?:sender(?:\s+name)?|from|paid\s+by)\s*[:=-]?\s*([^\n;|]{2,80}?)(?:\s+(?:on|date|time|ref|session|narration|bal)\b|$)/i,
    ],
    referencePatterns: [
      /\b(?:session\s*id|transaction\s*ref(?:erence)?|ref(?:erence)?|order\s*id)\s*[:=#-]?\s*([a-z0-9][a-z0-9/_-]{5,48})/i,
    ],
  });
}

export const moniepointParser: AlertParserModule = {
  bank: "moniepoint",
  displayName: "Moniepoint",
  maturity: BANK_MATURITY,
  matches,
  parse,
};
