/**
 * Currency, date, and WhatsApp formatting helpers.
 * All money values are integer kobo throughout the app.
 */

export function formatNaira(kobo: number): string {
  if (!Number.isFinite(kobo)) return "₦0.00";
  const isNegative = kobo < 0;
  const abs = Math.abs(Math.trunc(kobo));
  const naira = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${isNegative ? "-" : ""}₦${naira.toLocaleString("en-NG")}.${frac}`;
}

export function formatNairaCompact(kobo: number): string {
  if (!Number.isFinite(kobo)) return "₦0";
  const isNegative = kobo < 0;
  const abs = Math.abs(Math.trunc(kobo));
  const naira = Math.floor(abs / 100);
  const frac = abs % 100;
  const base = `${isNegative ? "-" : ""}₦${naira.toLocaleString("en-NG")}`;
  return frac === 0 ? base : `${base}.${String(frac).padStart(2, "0")}`;
}

/**
 * Parses a user-entered Naira string (e.g. "12500", "12,500.50") to integer kobo.
 * Returns null for invalid or negative inputs.
 */
export function parseNairaInputToKobo(raw: string): number | null {
  const cleaned = raw.replace(/[₦,\s]|NGN/gi, "").trim();
  if (!cleaned) return null;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match || !match[1]) return null;
  const whole = Number.parseInt(match[1], 10);
  const frac = Number.parseInt(((match[2] ?? "") + "00").slice(0, 2), 10);
  const kobo = whole * 100 + frac;
  if (!Number.isSafeInteger(kobo) || kobo < 0) return null;
  return kobo;
}

export function formatShortDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(date);
}

/**
 * Normalizes a Nigerian WhatsApp phone number to international digits (e.g. 2348012345678).
 */
export function normalizeWhatsAppDigits(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("234") && digits.length >= 13) return digits;
  if (digits.startsWith("0") && digits.length === 11) return `234${digits.slice(1)}`;
  if (digits.length >= 10 && digits.length <= 15) return digits;
  return null;
}

export function buildWhatsAppReminderUrl(params: {
  buyerName: string;
  totalKobo: number;
  dealUrl: string;
  phoneNumber?: string | null;
}): string {
  const greeting = params.buyerName.trim() ? `Hi ${params.buyerName.trim()},` : "Hi,";
  const text = `${greeting} quick reminder on your order (${formatNaira(params.totalKobo)}). Review terms and upload your transfer screenshot here: ${params.dealUrl}`;
  const encoded = encodeURIComponent(text);
  const phone = normalizeWhatsAppDigits(params.phoneNumber);
  return phone
    ? `https://wa.me/${phone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
