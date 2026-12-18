import { accessParser } from "./access";
import { genericParser } from "./generic";
import { gtbankParser } from "./gtbank";
import { moniepointParser } from "./moniepoint";
import { opayParser } from "./opay";
import type { AlertParserModule, BankId, ParsedAlert } from "./types";
import { zenithParser } from "./zenith";

export const BANK_PARSERS: readonly AlertParserModule[] = [
  gtbankParser,
  accessParser,
  zenithParser,
  opayParser,
  moniepointParser,
];

const PARSER_BY_BANK: Record<BankId, AlertParserModule> = {
  gtbank: gtbankParser,
  access: accessParser,
  zenith: zenithParser,
  opay: opayParser,
  moniepoint: moniepointParser,
  unknown: genericParser,
};

/**
 * Identifies the bank sending a pasted SMS or email alert.
 * Checks header/first line first so a sender's bank suffix (e.g. "FROM ... /OPAY")
 * does not override the receiving bank's alert header (e.g. "GTBank Alert").
 */
export function detectBank(text: string): BankId {
  const normalized = text.trim();
  if (!normalized) return "unknown";

  const firstLine = normalized.split(/\r?\n/, 1)[0] ?? "";
  for (const parser of BANK_PARSERS) {
    if (parser.matches(firstLine)) {
      return parser.bank;
    }
  }

  // Fallback to full body scan, avoiding sender/channel mentions when possible.
  const withoutSenderRouting = normalized.replace(
    /\b(?:from|sender)\s*[:=-]?\s*[^\n;|]{0,80}/gi,
    " ",
  );
  for (const parser of BANK_PARSERS) {
    if (parser.matches(withoutSenderRouting)) {
      return parser.bank;
    }
  }

  for (const parser of BANK_PARSERS) {
    if (parser.matches(normalized)) {
      return parser.bank;
    }
  }

  return "unknown";
}

/**
 * Routes a pasted alert text through detectBank() and parses it.
 * Note: returns debit alerts too so the matching engine can flag them as SUSPICIOUS.
 * Use isCreditAlert() when filtering strictly for credit alerts.
 */
export function parseAlert(text: string): ParsedAlert | null {
  const bank = detectBank(text);
  const parser = PARSER_BY_BANK[bank];
  const parsed = parser.parse(text);
  if (parsed) return parsed;
  if (bank !== "unknown") {
    return genericParser.parse(text);
  }
  return null;
}

export function isCreditAlert(alert: ParsedAlert | null): alert is ParsedAlert {
  return alert !== null && alert.direction === "credit";
}

export function parseCreditAlert(text: string): ParsedAlert | null {
  const parsed = parseAlert(text);
  return isCreditAlert(parsed) ? parsed : null;
}
