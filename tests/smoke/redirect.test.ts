import { describe, expect, it } from "vitest";
import { sanitizeNextPath } from "@/lib/security/redirect";

describe("sanitizeNextPath", () => {
  it("allows safe relative paths with query strings", () => {
    expect(sanitizeNextPath("/deal/123?tab=timeline")).toBe(
      "/deal/123?tab=timeline",
    );
    expect(sanitizeNextPath("/new")).toBe("/new");
  });

  it("blocks external, protocol-relative, and malformed targets", () => {
    expect(sanitizeNextPath("https://evil.example")).toBe("/");
    expect(sanitizeNextPath("//evil.example/path")).toBe("/");
    expect(sanitizeNextPath("/\\evil.example")).toBe("/");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeNextPath(null)).toBe("/");
    expect(sanitizeNextPath("")).toBe("/");
  });
});
