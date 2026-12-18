export type BankId =
  | "gtbank"
  | "access"
  | "zenith"
  | "opay"
  | "moniepoint"
  | "unknown";

export type AlertDirection = "credit" | "debit";

export type ParserMaturity = "experimental" | "sample-backed";

export type ParsedAlert = {
  amount: number; // integer kobo (e.g. NGN 5,000.00 => 500000)
  currency: string; // normalized ISO currency code (e.g. "NGN")
  senderName: string | null;
  bank: BankId;
  reference: string | null;
  timestamp: string | null; // ISO-8601 UTC string when parsed
  direction: AlertDirection;
  confidence: number; // 0..1
  experimental: boolean; // true until validated against real redacted bank samples
};

export type AlertParserModule = {
  bank: BankId;
  displayName: string;
  maturity: ParserMaturity;
  matches: (text: string) => boolean;
  parse: (text: string) => ParsedAlert | null;
};
