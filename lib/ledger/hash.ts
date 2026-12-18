import { createHash } from "node:crypto";
import type { EventActor, Json } from "@/lib/types/database";

export const GENESIS_HASH = "0".repeat(64);

export type LedgerEventInput = {
  prev_hash: string;
  seq: number;
  type: string;
  actor: EventActor;
  payload: Record<string, Json | undefined>;
  created_at: string;
  evidence_hash: string | null;
};

export type LedgerEventRecord = LedgerEventInput & {
  id?: string;
  deal_id?: string;
  evidence_path?: string | null;
  hash: string;
};

export type ChainVerificationResult = {
  valid: boolean;
  eventCount: number;
  brokenAtSeq: number | null;
  reason: string | null;
};

/**
 * Produces deterministic compact JSON with recursively sorted keys so hashes
 * remain stable after round-tripping through Postgres jsonb.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "number") {
    return JSON.stringify(value);
  }
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const parts = value.map((item) =>
      item === undefined ? "null" : canonicalJson(item),
    );
    return `[${parts.join(",")}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort();
    const parts = keys.map(
      (key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`,
    );
    return `{${parts.join(",")}}`;
  }
  return "null";
}

export function normalizeIsoTimestamp(raw: string): string {
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid ledger timestamp: "${raw}"`);
  }
  return new Date(ms).toISOString();
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

/**
 * Computes sha256(prev_hash | seq | type | actor | canonicalJson(payload) | created_at | evidence_hash).
 * Pipe separators prevent boundary-ambiguity collisions across concatenated fields.
 */
export function computeEventHash(event: LedgerEventInput): string {
  const preimage = [
    event.prev_hash,
    String(event.seq),
    event.type,
    event.actor,
    canonicalJson(event.payload ?? {}),
    normalizeIsoTimestamp(event.created_at),
    event.evidence_hash ?? "",
  ].join("|");
  return sha256Hex(preimage);
}

/**
 * Pure verifier for an ordered (or unordered) list of deal_events.
 * Detects payload/actor/type/timestamp/evidence edits, gaps, duplicates,
 * broken prev_hash links, and invalid genesis hashes.
 */
export function verifyEventChain(
  events: ReadonlyArray<LedgerEventRecord>,
): ChainVerificationResult {
  if (events.length === 0) {
    return {
      valid: true,
      eventCount: 0,
      brokenAtSeq: null,
      reason: null,
    };
  }

  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < events.length; i += 1) {
    const event = events[i];
    if (!event) continue;
    const expectedSeq = i + 1;

    if (event.seq !== expectedSeq) {
      return {
        valid: false,
        eventCount: events.length,
        brokenAtSeq: event.seq,
        reason: `Sequence mismatch at position ${expectedSeq}: found seq ${event.seq}.`,
      };
    }

    if (event.prev_hash !== expectedPrevHash) {
      return {
        valid: false,
        eventCount: events.length,
        brokenAtSeq: event.seq,
        reason: `Broken prev_hash link at seq ${event.seq}.`,
      };
    }

    let recomputedHash: string;
    try {
      recomputedHash = computeEventHash(event);
    } catch {
      return {
        valid: false,
        eventCount: events.length,
        brokenAtSeq: event.seq,
        reason: `Invalid timestamp or payload at seq ${event.seq}.`,
      };
    }

    if (event.hash !== recomputedHash) {
      return {
        valid: false,
        eventCount: events.length,
        brokenAtSeq: event.seq,
        reason: `Event hash mismatch at seq ${event.seq}: record content appears altered.`,
      };
    }

    expectedPrevHash = event.hash;
  }

  return {
    valid: true,
    eventCount: events.length,
    brokenAtSeq: null,
    reason: null,
  };
}
