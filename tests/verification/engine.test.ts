import { describe, expect, it } from "vitest";
import type { ParsedAlert } from "@/lib/parsers";
import {
  VERIFICATION_DISCLAIMER,
  compareSenderNames,
  screenshotExtractionSchema,
  verifyPayment,
  type ScreenshotExtraction,
} from "@/lib/verification";

function makeAlert(overrides: Partial<ParsedAlert> = {}): ParsedAlert {
  return {
    amount: 2500000, // ₦25,000.00
    currency: "NGN",
    senderName: "CHINEDU OKAFOR",
    bank: "gtbank",
    reference: "00001326121814309901",
    timestamp: "2026-12-18T13:30:00.000Z",
    direction: "credit",
    confidence: 0.85,
    experimental: false,
    ...overrides,
  };
}

function makeScreenshot(
  overrides: Partial<ScreenshotExtraction> = {},
): ScreenshotExtraction {
  return {
    bank_app: "OPay",
    amount: 2500000,
    currency: "NGN",
    sender_name: "Chinedu Okafor",
    recipient_name: "Zuro Gadgets",
    reference_or_session_id: "00001326121814309901",
    timestamp: "2026-12-18T13:28:00.000Z",
    status_text: "Transfer Successful",
    visual_anomalies: [],
    ...overrides,
  };
}

describe("verifyPayment matching engine", () => {
  it("returns VERIFIED on exact match across alert, screenshot, and deal total", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert(),
      screenshot: makeScreenshot(),
    });

    expect(result.verdict).toBe("VERIFIED");
    expect(result.disclaimer).toBe(VERIFICATION_DISCLAIMER);
    expect(result.checks.amountMatchesDealTotal).toBe(true);
    expect(result.checks.amountMatchesScreenshot).toBe(true);
    expect(result.checks.senderNameStatus).toBe("match");
    expect(result.checks.referenceMatches).toBe(true);
    expect(result.checks.withinTimeWindow).toBe(true);
    expect(result.checks.isDuplicate).toBe(false);
    expect(result.reasons.some((r) => r.severity === "mismatch")).toBe(false);
  });

  it("matches sender names when word order is swapped", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ senderName: "OKAFOR CHINEDU" }),
      screenshot: makeScreenshot({ sender_name: "Chinedu Okafor" }),
    });
    expect(result.verdict).toBe("VERIFIED");
    expect(result.checks.senderNameStatus).toBe("match");
  });

  it("matches sender names with initials", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ senderName: "C. OKAFOR" }),
      screenshot: makeScreenshot({ sender_name: "Chinedu Okafor" }),
    });
    expect(result.verdict).toBe("VERIFIED");
    expect(result.checks.senderNameStatus).toBe("match");
  });

  it("matches sender names with extra middle name", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ senderName: "Chinedu Emeka Okafor" }),
      screenshot: makeScreenshot({ sender_name: "Chinedu Okafor" }),
    });
    expect(result.verdict).toBe("VERIFIED");
    expect(result.checks.senderNameStatus).toBe("match");
  });

  it("tolerates a single-character OCR typo in sender surname", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ senderName: "Chinedu Okafor" }),
      screenshot: makeScreenshot({ sender_name: "Chinedu Okafpr" }),
    });
    expect(result.verdict).toBe("VERIFIED");
    expect(result.checks.senderNameStatus).toBe("match");
  });

  it("ignores honorific titles when comparing sender names", () => {
    expect(compareSenderNames("Chief Chinedu Okafor", "Mr. Okafor Chinedu").status).toBe(
      "match",
    );
  });

  it("flags SUSPICIOUS on conflicting single-letter-only initials", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ senderName: "C. O." }),
      screenshot: makeScreenshot({ sender_name: "C. A." }),
    });
    expect(result.verdict).toBe("SUSPICIOUS");
    expect(result.reasons.some((r) => r.code === "SENDER_NAME_MISMATCH")).toBe(true);
  });

  it("flags SUSPICIOUS when sender names are clearly different", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ senderName: "AMINA BELLO" }),
      screenshot: makeScreenshot({ sender_name: "Chinedu Okafor" }),
    });
    expect(result.verdict).toBe("SUSPICIOUS");
    const mismatch = result.reasons.find((r) => r.code === "SENDER_NAME_MISMATCH");
    expect(mismatch?.field).toBe("sender_name");
  });

  it("warns without failing hard on partial surname overlap", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ senderName: "Tunde Adeyemi" }),
      screenshot: makeScreenshot({ sender_name: "Bola Adeyemi" }),
    });
    expect(result.verdict).toBe("VERIFIED");
    expect(result.checks.senderNameStatus).toBe("partial");
    expect(result.reasons.some((r) => r.code === "SENDER_NAME_PARTIAL")).toBe(true);
  });

  it("flags SUSPICIOUS when alert amount is off by one kobo from deal total", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ amount: 2499999 }),
      screenshot: makeScreenshot({ amount: 2499999 }),
    });
    expect(result.verdict).toBe("SUSPICIOUS");
    const mismatch = result.reasons.find((r) => r.code === "AMOUNT_DEAL_MISMATCH");
    expect(mismatch?.field).toBe("deal_total");
  });

  it("flags SUSPICIOUS when screenshot amount is off by one kobo from alert", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ amount: 2500000 }),
      screenshot: makeScreenshot({ amount: 2500001 }),
    });
    expect(result.verdict).toBe("SUSPICIOUS");
    const mismatch = result.reasons.find(
      (r) => r.code === "AMOUNT_SCREENSHOT_MISMATCH",
    );
    expect(mismatch?.field).toBe("amount");
  });

  it("flags SUSPICIOUS when the pasted alert is a debit alert", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ direction: "debit" }),
      screenshot: makeScreenshot(),
    });
    expect(result.verdict).toBe("SUSPICIOUS");
    expect(result.checks.isCredit).toBe(false);
    expect(result.reasons.some((r) => r.code === "DEBIT_ALERT")).toBe(true);
  });

  it("flags SUSPICIOUS when alert reference was already used by another deal", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ reference: "OP-2026-1218-99" }),
      screenshot: makeScreenshot({ reference_or_session_id: "OP-2026-1218-99" }),
      usedReferencesByOtherDeals: ["op2026121899"],
    });
    expect(result.verdict).toBe("SUSPICIOUS");
    expect(result.checks.isDuplicate).toBe(true);
    expect(result.reasons.some((r) => r.code === "DUPLICATE_ALERT")).toBe(true);
  });

  it("flags SUSPICIOUS when existingAlertDealId belongs to another deal", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert(),
      screenshot: makeScreenshot(),
      existingAlertDealId: "deal-A",
      currentDealId: "deal-B",
    });
    expect(result.verdict).toBe("SUSPICIOUS");
    expect(result.checks.isDuplicate).toBe(true);
  });

  it("does not flag duplicate when re-verifying the same deal", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert(),
      screenshot: makeScreenshot(),
      existingAlertDealId: "deal-A",
      currentDealId: "deal-A",
    });
    expect(result.verdict).toBe("VERIFIED");
    expect(result.checks.isDuplicate).toBe(false);
  });

  it("flags SUSPICIOUS when alert and screenshot timestamps exceed default 24h window", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ timestamp: "2026-12-18T13:30:00.000Z" }),
      screenshot: makeScreenshot({ timestamp: "2026-12-17T13:29:00.000Z" }),
    });
    expect(result.verdict).toBe("SUSPICIOUS");
    expect(result.checks.withinTimeWindow).toBe(false);
    expect(result.reasons.some((r) => r.code === "TIMESTAMP_OUT_OF_WINDOW")).toBe(
      true,
    );
  });

  it("respects a custom configurable time window", () => {
    const outside = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ timestamp: "2026-12-18T16:00:00.000Z" }),
      screenshot: makeScreenshot({ timestamp: "2026-12-18T13:00:00.000Z" }),
      timeWindowHours: 2,
    });
    expect(outside.verdict).toBe("SUSPICIOUS");

    const inside = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ timestamp: "2026-12-18T14:30:00.000Z" }),
      screenshot: makeScreenshot({ timestamp: "2026-12-18T13:00:00.000Z" }),
      timeWindowHours: 2,
    });
    expect(inside.verdict).toBe("VERIFIED");
  });

  it("accepts timestamps at the exact 24h boundary", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ timestamp: "2026-12-18T13:30:00.000Z" }),
      screenshot: makeScreenshot({ timestamp: "2026-12-17T13:30:00.000Z" }),
    });
    expect(result.verdict).toBe("VERIFIED");
    expect(result.checks.withinTimeWindow).toBe(true);
  });

  it("flags SUSPICIOUS when reference IDs differ", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ reference: "REF000001" }),
      screenshot: makeScreenshot({ reference_or_session_id: "REF000002" }),
    });
    expect(result.verdict).toBe("SUSPICIOUS");
    const mismatch = result.reasons.find((r) => r.code === "REFERENCE_MISMATCH");
    expect(mismatch?.field).toBe("reference");
  });

  it("matches references ignoring case, spaces, and hyphens", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ reference: "OP-2026-1218-99" }),
      screenshot: makeScreenshot({ reference_or_session_id: "op 2026121899" }),
    });
    expect(result.verdict).toBe("VERIFIED");
    expect(result.checks.referenceMatches).toBe(true);
  });

  it("flags SUSPICIOUS on currency mismatch", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ currency: "USD" }),
      screenshot: makeScreenshot({ currency: "NGN" }),
    });
    expect(result.verdict).toBe("SUSPICIOUS");
    expect(result.reasons.some((r) => r.code === "CURRENCY_MISMATCH")).toBe(true);
  });

  it("returns NOT_FOUND_YET with delay guidance when no alert is pasted", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: null,
      screenshot: makeScreenshot(),
    });
    expect(result.verdict).toBe("NOT_FOUND_YET");
    expect(result.checks.hasAlert).toBe(false);
    expect(result.reasons[0]?.message.toLowerCase()).toContain("delayed");
  });

  it("handles missing screenshot fields gracefully without blocking a valid credit alert", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert(),
      screenshot: makeScreenshot({
        amount: null,
        sender_name: null,
        reference_or_session_id: null,
        timestamp: null,
      }),
    });
    expect(result.verdict).toBe("VERIFIED");
    expect(result.checks.amountMatchesScreenshot).toBeNull();
    expect(result.checks.senderNameStatus).toBe("unavailable");
    expect(result.checks.referenceMatches).toBeNull();
    expect(result.checks.withinTimeWindow).toBeNull();
  });

  it("never triggers SUSPICIOUS solely from vision anomalies, EXIF flags, or status warnings", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: makeAlert({ experimental: true }),
      screenshot: makeScreenshot({
        status_text: "Pending",
        visual_anomalies: ["Misaligned amount baseline", "Inconsistent font weight"],
      }),
      exifFlags: ["Software header indicates Adobe Photoshop"],
    });
    expect(result.verdict).toBe("VERIFIED");
    expect(result.extraSignals.some((s) => s.source === "vision")).toBe(true);
    expect(result.extraSignals.some((s) => s.source === "exif")).toBe(true);
    expect(result.extraSignals.some((s) => s.source === "status_text")).toBe(true);
    expect(result.extraSignals.some((s) => s.source === "metadata")).toBe(true);
  });

  it("validates screenshot extraction schema and rejects invalid amounts", () => {
    const valid = screenshotExtractionSchema.parse(makeScreenshot());
    expect(valid.amount).toBe(2500000);
    expect(() =>
      screenshotExtractionSchema.parse({
        ...makeScreenshot(),
        amount: 25000.5,
      }),
    ).toThrow();
  });

  it("rejects non-positive or non-integer expected deal total", () => {
    expect(() =>
      verifyPayment({
        expectedDealTotalKobo: 0,
        alert: makeAlert(),
        screenshot: null,
      }),
    ).toThrow();
    expect(() =>
      verifyPayment({
        expectedDealTotalKobo: 100.5,
        alert: makeAlert(),
        screenshot: null,
      }),
    ).toThrow();
  });
});
