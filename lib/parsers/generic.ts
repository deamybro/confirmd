import type { AlertParserModule, ParsedAlert } from "./types";
import { buildParsedAlert } from "./utils";

/**
 * EXPERIMENTAL generic fallback parser for banks outside the named modules.
 */
export const BANK_MATURITY = "experimental" as const;

export function matches(): boolean {
  return true;
}

export function parse(text: string): ParsedAlert | null {
  return buildParsedAlert({
    text,
    bank: "unknown",
    experimental: true,
    bankRecognized: false,
  });
}

export const genericParser: AlertParserModule = {
  bank: "unknown",
  displayName: "Generic (fallback)",
  maturity: BANK_MATURITY,
  matches,
  parse,
};
