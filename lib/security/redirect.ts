/**
 * Restricts post-auth redirect targets to same-origin relative paths so
 * `?next=` can never be abused as an open redirect.
 */
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return "/";
  if (trimmed.startsWith("//")) return "/";
  if (trimmed.includes("\\")) return "/";
  // Block scheme-like strings and control characters
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return "/";
  try {
    const parsed = new URL(trimmed, "http://confirmd.local");
    if (parsed.origin !== "http://confirmd.local") return "/";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}
