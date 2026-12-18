import { describe, expect, it } from "vitest";
import { computeDealTotalKobo, createDealSchema } from "@/lib/deals/schemas";
import { getServerSupabaseAdminEnv } from "@/lib/env";
import {
  buildWhatsAppReminderUrl,
  formatNaira,
  normalizeWhatsAppDigits,
  parseNairaInputToKobo,
} from "@/lib/format";
import {
  detectImageTypeFromBytes,
  scanImageMetadataFlags,
  sha256BytesHex,
} from "@/lib/security/image";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  generatePublicToken,
  isValidPublicTokenFormat,
} from "@/lib/security/tokens";

describe("format helpers", () => {
  it("formats kobo cleanly as Naira", () => {
    expect(formatNaira(2500000)).toBe("₦25,000.00");
    expect(formatNaira(125075)).toBe("₦1,250.75");
  });

  it("parses Naira text inputs into exact integer kobo", () => {
    expect(parseNairaInputToKobo("₦25,000.50")).toBe(2500050);
    expect(parseNairaInputToKobo("5000")).toBe(500000);
    expect(parseNairaInputToKobo("-100")).toBeNull();
    expect(parseNairaInputToKobo("abc")).toBeNull();
  });

  it("normalizes Nigerian WhatsApp numbers and builds wa.me links", () => {
    expect(normalizeWhatsAppDigits("0803 123 4567")).toBe("2348031234567");
    expect(normalizeWhatsAppDigits("+2348031234567")).toBe("2348031234567");
    const url = buildWhatsAppReminderUrl({
      buyerName: "Chinedu",
      totalKobo: 2500000,
      dealUrl: "https://confirmd.app/d/abc",
      phoneNumber: "08031234567",
    });
    expect(url).toContain("https://wa.me/2348031234567?text=");
    expect(url).toContain(encodeURIComponent("Chinedu"));
  });
});

describe("security helpers", () => {
  it("generates 128-bit URL-safe public tokens matching format rules", () => {
    const t1 = generatePublicToken();
    const t2 = generatePublicToken();
    expect(t1).not.toBe(t2);
    expect(isValidPublicTokenFormat(t1)).toBe(true);
    expect(isValidPublicTokenFormat("too-short")).toBe(false);
    expect(isValidPublicTokenFormat("../../etc/passwd")).toBe(false);
  });

  it("validates image magic bytes and flags editing tool metadata", () => {
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const jpg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const fakePng = new Uint8Array(new TextEncoder().encode("<html>not image</html>"));

    expect(detectImageTypeFromBytes(png)?.mime).toBe("image/png");
    expect(detectImageTypeFromBytes(jpg)?.mime).toBe("image/jpeg");
    expect(detectImageTypeFromBytes(webp)?.mime).toBe("image/webp");
    expect(detectImageTypeFromBytes(fakePng)).toBeNull();
    expect(sha256BytesHex(png)).toHaveLength(64);

    const editedBytes = new Uint8Array([
      ...png,
      ...new TextEncoder().encode("Software: Adobe Photoshop 2026"),
    ]);
    expect(scanImageMetadataFlags(editedBytes)).toContain(
      "Metadata mentions Adobe Photoshop",
    );
  });

  it("rate limits requests per key within window", () => {
    const key = `test-limit-${Date.now()}`;
    expect(checkRateLimit({ key, limit: 2, windowMs: 10_000 }).allowed).toBe(true);
    expect(checkRateLimit({ key, limit: 2, windowMs: 10_000 }).allowed).toBe(true);
    const blocked = checkRateLimit({ key, limit: 2, windowMs: 10_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });
});

describe("deal schemas", () => {
  it("computes integer-kobo total and validates create payload", () => {
    const parsed = createDealSchema.parse({
      buyer_name: "Ada",
      items: [{ name: "Powerbank", qty: 2, unit_price_kobo: 1200000 }],
      delivery_fee_kobo: 250000,
      delivery_location: "Awka",
    });
    expect(computeDealTotalKobo(parsed.items, parsed.delivery_fee_kobo)).toBe(
      2650000,
    );
  });
});

describe("env helpers", () => {
  it("allows blank optional AI env vars when reading Supabase admin env", () => {
    const prev = { ...process.env };
    try {
      process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "sb_publishable_test";
      process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_test";
      process.env.ANTHROPIC_API_KEY = "";
      const env = getServerSupabaseAdminEnv();
      expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe("sb_secret_test");
    } finally {
      process.env = prev;
    }
  });
});
