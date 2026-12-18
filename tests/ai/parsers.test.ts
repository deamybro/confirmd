import { afterEach, describe, expect, it } from "vitest";
import { parsedChatResultSchema } from "@/lib/ai/chat-parser";
import {
  detectConfiguredAiProvider,
  extractJsonObjectText,
} from "@/lib/ai/provider";
import {
  normalizeRawAmountToKobo,
  normalizeTimestamp,
} from "@/lib/ai/screenshot-extractor";
import {
  VERIFICATION_DISCLAIMER,
  verificationResultSchema,
  verifyPayment,
} from "@/lib/verification";

const ORIG_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIG_ENV };
});

describe("AI provider and JSON helpers", () => {
  it("selects anthropic by default, gemini fallback, or explicit AI_PROVIDER override", () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.AI_PROVIDER;
    expect(detectConfiguredAiProvider()).toBeNull();

    process.env.GEMINI_API_KEY = "gem-test";
    expect(detectConfiguredAiProvider()).toBe("gemini");

    process.env.ANTHROPIC_API_KEY = "ant-test";
    expect(detectConfiguredAiProvider()).toBe("anthropic");

    process.env.AI_PROVIDER = "gemini";
    expect(detectConfiguredAiProvider()).toBe("gemini");
  });

  it("extracts JSON objects from fenced markdown or surrounding prose", () => {
    expect(extractJsonObjectText('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(extractJsonObjectText('Here is the result:\n{"b":2}\nDone.')).toBe(
      '{"b":2}',
    );
  });

  it("normalizes screenshot amounts to exact integer kobo", () => {
    expect(normalizeRawAmountToKobo("₦25,000.00")).toBe(2500000);
    expect(normalizeRawAmountToKobo("N15,500.5")).toBe(1550050);
    expect(normalizeRawAmountToKobo("NGN 3,000")).toBe(300000);
    expect(normalizeRawAmountToKobo(25000)).toBe(2500000);
    expect(normalizeRawAmountToKobo(19.99)).toBe(1999);
    expect(normalizeRawAmountToKobo(null)).toBeNull();
    expect(normalizeRawAmountToKobo("0.00")).toBeNull();
    expect(normalizeRawAmountToKobo("unreadable")).toBeNull();
  });

  it("normalizes Nigerian WAT screenshot timestamps that Date.parse rejects", () => {
    expect(normalizeTimestamp("18 Dec 2026, 14:30 WAT")).toBe(
      "2026-12-18T13:30:00.000Z",
    );
    expect(normalizeTimestamp("2026-12-18T13:30:00Z")).toBe(
      "2026-12-18T13:30:00.000Z",
    );
    expect(normalizeTimestamp("not a date")).toBeNull();
  });

  it("validates chat parser drafts with nullable unknown prices", () => {
    const parsed = parsedChatResultSchema.parse({
      items: [{ name: "Powerbank", qty: 2, unit_price_kobo: null }],
      delivery_fee_kobo: 200000,
      delivery_location: "Awka",
      notes: "Urgent",
      ambiguities: ["What is the unit price for Powerbank?"],
    });
    expect(parsed.items[0]?.unit_price_kobo).toBeNull();
    expect(parsed.delivery_fee_kobo).toBe(200000);
  });

  it("round-trips verifyPayment output cleanly through verificationResultSchema", () => {
    const result = verifyPayment({
      expectedDealTotalKobo: 2500000,
      alert: null,
      screenshot: null,
    });
    const parsed = verificationResultSchema.parse(result);
    expect(parsed.verdict).toBe("NOT_FOUND_YET");
    expect(parsed.disclaimer).toBe(VERIFICATION_DISCLAIMER);
  });
});
