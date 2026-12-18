import { z } from "zod";

export const VERIFICATION_DISCLAIMER =
  "Risk signals, not a guarantee. Confirm funds in your bank app before releasing goods.";

/**
 * Structured output returned by Claude vision screenshot extraction.
 * All fields may be null when not clearly visible; never guessed.
 * Monetary amount is stored as integer kobo once normalized.
 */
export const screenshotExtractionSchema = z.object({
  bank_app: z.string().nullable(),
  amount: z.number().int().positive().safe().nullable(),
  currency: z.string().nullable(),
  sender_name: z.string().nullable(),
  recipient_name: z.string().nullable(),
  reference_or_session_id: z.string().nullable(),
  timestamp: z.string().nullable(),
  status_text: z.string().nullable(),
  visual_anomalies: z.array(z.string()).default([]),
});

export type ScreenshotExtraction = z.infer<typeof screenshotExtractionSchema>;

export type VerificationVerdict =
  | "VERIFIED"
  | "NOT_FOUND_YET"
  | "SUSPICIOUS";

export type VerificationField =
  | "alert"
  | "amount"
  | "deal_total"
  | "sender_name"
  | "reference"
  | "timestamp"
  | "currency"
  | "direction"
  | "duplicate";

export type ReasonSeverity = "ok" | "info" | "warning" | "mismatch";

export type VerificationReason = {
  code: string;
  field: VerificationField;
  severity: ReasonSeverity;
  message: string;
};

export type ExtraSignalSource = "vision" | "exif" | "metadata" | "status_text";

export type ExtraSignal = {
  code: string;
  source: ExtraSignalSource;
  message: string;
};

export type VerificationChecks = {
  hasAlert: boolean;
  isCredit: boolean;
  amountMatchesDealTotal: boolean | null;
  amountMatchesScreenshot: boolean | null;
  senderNameStatus: "match" | "partial" | "mismatch" | "unavailable";
  senderNameScore: number | null;
  referenceMatches: boolean | null;
  withinTimeWindow: boolean | null;
  timeDiffMinutes: number | null;
  isDuplicate: boolean;
};

export type VerificationResult = {
  verdict: VerificationVerdict;
  reasons: VerificationReason[];
  extraSignals: ExtraSignal[];
  checks: VerificationChecks;
  disclaimer: string;
};

const verificationReasonSchema = z.object({
  code: z.string(),
  field: z.enum([
    "alert",
    "amount",
    "deal_total",
    "sender_name",
    "reference",
    "timestamp",
    "currency",
    "direction",
    "duplicate",
  ]),
  severity: z.enum(["ok", "info", "warning", "mismatch"]),
  message: z.string(),
});

const extraSignalSchema = z.object({
  code: z.string(),
  source: z.enum(["vision", "exif", "metadata", "status_text"]),
  message: z.string(),
});

const verificationChecksSchema = z.object({
  hasAlert: z.boolean(),
  isCredit: z.boolean(),
  amountMatchesDealTotal: z.boolean().nullable(),
  amountMatchesScreenshot: z.boolean().nullable(),
  senderNameStatus: z.enum(["match", "partial", "mismatch", "unavailable"]),
  senderNameScore: z.number().nullable(),
  referenceMatches: z.boolean().nullable(),
  withinTimeWindow: z.boolean().nullable(),
  timeDiffMinutes: z.number().nullable(),
  isDuplicate: z.boolean(),
});

export const verificationResultSchema = z.object({
  verdict: z.enum(["VERIFIED", "NOT_FOUND_YET", "SUSPICIOUS"]),
  reasons: z.array(verificationReasonSchema),
  extraSignals: z.array(extraSignalSchema),
  checks: verificationChecksSchema,
  disclaimer: z.string(),
});
