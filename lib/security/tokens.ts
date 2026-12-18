import { randomBytes } from "node:crypto";

/**
 * Generates an unguessable 128-bit random URL-safe public token (22 chars).
 * Satisfies the database check constraint `char_length(public_token) >= 22`.
 */
export function generatePublicToken(): string {
  return randomBytes(16).toString("base64url");
}

export function isValidPublicTokenFormat(token: string): boolean {
  return /^[A-Za-z0-9_-]{22,64}$/.test(token);
}
