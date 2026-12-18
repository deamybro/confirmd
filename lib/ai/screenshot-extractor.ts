import { z } from "zod";
import { extractTimestamp, parseDecimalToKobo } from "@/lib/parsers";
import {
  normalizeCurrency,
  screenshotExtractionSchema,
  type ScreenshotExtraction,
} from "@/lib/verification";
import { callAiJsonWithRetry, type AiProviderName } from "./provider";

const SCREENSHOT_SYSTEM_PROMPT = `You extract visible fields from Nigerian bank transfer screenshots (OPay, Moniepoint, GTBank, Access, Zenith, PalmPay, Kuda, UBA, FirstBank, etc.).

Return ONLY a valid JSON object matching this exact shape (no markdown, no explanation):
{
  "bank_app": string | null,
  "amount": string | number | null,
  "currency": string | null,
  "sender_name": string | null,
  "recipient_name": string | null,
  "reference_or_session_id": string | null,
  "timestamp": string | null,
  "status_text": string | null,
  "visual_anomalies": string[]
}

Strict rules:
- Return null for ANY field that is not clearly visible or legible. NEVER guess or fabricate values.
- For "amount", copy the exact visible transfer amount (e.g. "25,000.00"), NOT account balance or fees.
- For "currency", return ISO code like "NGN" if shown (₦, N, NGN => "NGN"), else null.
- For "timestamp", convert to ISO-8601 UTC assuming WAT (+01:00) if timezone is omitted, else null if ambiguous or missing.
- For "visual_anomalies", list only observable UI/image irregularities (e.g., misaligned baseline, clipped text, mismatched font weight, unusual blur). Use [] if none are apparent. These are weak hints only.`;

const rawVisionSchema = z.object({
  bank_app: z.string().nullable().optional().default(null),
  amount: z.union([z.string(), z.number(), z.null()]).optional().default(null),
  currency: z.string().nullable().optional().default(null),
  sender_name: z.string().nullable().optional().default(null),
  recipient_name: z.string().nullable().optional().default(null),
  reference_or_session_id: z.string().nullable().optional().default(null),
  timestamp: z.string().nullable().optional().default(null),
  status_text: z.string().nullable().optional().default(null),
  visual_anomalies: z.array(z.string()).optional().default([]),
});

export function normalizeRawAmountToKobo(
  raw: string | number | null,
): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    return parseDecimalToKobo(raw.toFixed(2));
  }
  const cleaned = raw.replace(/[₦,\s]|ngn|naira/gi, "").replace(/^n(?=\d)/i, "").trim();
  return parseDecimalToKobo(cleaned);
}

function normalizeNullableText(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeTimestamp(value: string | null | undefined): string | null {
  const text = normalizeNullableText(value);
  if (!text) return null;
  const ms = Date.parse(text);
  if (!Number.isNaN(ms)) {
    return new Date(ms).toISOString();
  }
  // Fallback handles Nigerian formats such as "18 Dec 2026, 14:30 WAT" that Date.parse rejects.
  return extractTimestamp(text);
}

export async function extractScreenshotFields(params: {
  bytes: Uint8Array;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}): Promise<
  | { ok: true; extraction: ScreenshotExtraction; provider: AiProviderName }
  | { ok: false; error: string }
> {
  try {
    const base64Data = Buffer.from(params.bytes).toString("base64");
    const result = await callAiJsonWithRetry<ScreenshotExtraction>({
      options: {
        systemPrompt: SCREENSHOT_SYSTEM_PROMPT,
        userText:
          "Extract the transfer fields from this screenshot as JSON. Return null for anything not clearly visible.",
        image: { mimeType: params.mimeType, base64Data },
        maxTokens: 700,
      },
      parseAndValidate: (raw) => {
        const parsed = rawVisionSchema.parse(raw);
        return screenshotExtractionSchema.parse({
          bank_app: normalizeNullableText(parsed.bank_app),
          amount: normalizeRawAmountToKobo(parsed.amount),
          currency: normalizeCurrency(parsed.currency),
          sender_name: normalizeNullableText(parsed.sender_name),
          recipient_name: normalizeNullableText(parsed.recipient_name),
          reference_or_session_id: normalizeNullableText(
            parsed.reference_or_session_id,
          ),
          timestamp: normalizeTimestamp(parsed.timestamp),
          status_text: normalizeNullableText(parsed.status_text),
          visual_anomalies: parsed.visual_anomalies
            .map((item) => item.trim())
            .filter(Boolean)
            .slice(0, 10),
        });
      },
    });

    return { ok: true, extraction: result.data, provider: result.provider };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Could not read screenshot automatically. Enter visible fields manually.",
    };
  }
}
