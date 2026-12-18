import { describe, expect, it } from "vitest";
import {
  GENESIS_HASH,
  canonicalJson as tsCanonicalJson,
  computeEventHash as tsComputeEventHash,
  verifyEventChain,
} from "@/lib/ledger";
// @ts-expect-error -- seed.mjs is a plain Node ESM script without a .d.ts file
import { canonicalJson as seedCanonicalJson, computeEventHash as seedComputeEventHash } from "../../scripts/seed.mjs";

describe("scripts/seed.mjs ledger hash parity", () => {
  it("matches lib/ledger/hash.ts canonicalJson and computeEventHash identically", () => {
    const payload = {
      z: 1,
      a: { y: true, b: [3, 2, 1], drop: undefined },
      verdict: "VERIFIED",
    };

    expect(seedCanonicalJson(payload)).toBe(tsCanonicalJson(payload));

    const eventInput = {
      prev_hash: GENESIS_HASH,
      seq: 1,
      type: "PAYMENT_VERIFIED",
      actor: "system" as const,
      payload,
      created_at: "2026-12-18T14:30:00+00:00",
      evidence_hash: "a".repeat(64),
    };

    const seedHash = seedComputeEventHash(eventInput) as string;
    const tsHash = tsComputeEventHash(eventInput);
    expect(seedHash).toBe(tsHash);

    const check = verifyEventChain([
      {
        seq: 1,
        prev_hash: GENESIS_HASH,
        type: "DEAL_CREATED",
        actor: "seller",
        payload: { total_kobo: 2500000, nested: { b: 2, a: 1 } },
        created_at: "2026-12-18T14:30:00.000Z",
        evidence_hash: null,
        hash: seedComputeEventHash({
          prev_hash: GENESIS_HASH,
          seq: 1,
          type: "DEAL_CREATED",
          actor: "seller",
          payload: { nested: { a: 1, b: 2 }, total_kobo: 2500000 },
          created_at: "2026-12-18T14:30:00.000Z",
          evidence_hash: null,
        }) as string,
      },
    ]);
    expect(check.valid).toBe(true);
  });
});
