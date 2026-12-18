import { describe, expect, it } from "vitest";
import {
  GENESIS_HASH,
  InvalidTransitionError,
  canonicalJson,
  computeEventHash,
  resolveTransition,
  verifyEventChain,
  type DealEventType,
  type LedgerEventRecord,
} from "@/lib/ledger";
import type { DealStatus, EventActor, Json } from "@/lib/types/database";

function buildValidChain(): LedgerEventRecord[] {
  const specs: Array<{
    type: DealEventType;
    actor: EventActor;
    payload: Record<string, Json | undefined>;
    created_at: string;
    evidence_hash: string | null;
  }> = [
    {
      type: "DEAL_CREATED",
      actor: "seller",
      payload: { total_kobo: 2500000, item_count: 2 },
      created_at: "2026-12-18T10:00:00.000Z",
      evidence_hash: null,
    },
    {
      type: "TERMS_CONFIRMED",
      actor: "buyer",
      payload: { confirmed: true },
      created_at: "2026-12-18T10:05:12.345Z",
      evidence_hash: null,
    },
    {
      type: "PAYMENT_REPORTED",
      actor: "buyer",
      payload: { screenshot_id: "shot-1" },
      created_at: "2026-12-18T10:08:00.000Z",
      evidence_hash: "a".repeat(64),
    },
    {
      type: "PAYMENT_VERIFIED",
      actor: "system",
      payload: { verdict: "VERIFIED", amount_kobo: 2500000 },
      created_at: "2026-12-18T10:12:00.000Z",
      evidence_hash: null,
    },
    {
      type: "DISPATCHED",
      actor: "seller",
      payload: { note: "Sent with GIG rider" },
      created_at: "2026-12-18T11:00:00.000Z",
      evidence_hash: null,
    },
    {
      type: "DELIVERED",
      actor: "buyer",
      payload: { confirmed_receipt: true },
      created_at: "2026-12-18T15:30:00.000Z",
      evidence_hash: null,
    },
  ];

  const chain: LedgerEventRecord[] = [];
  let prevHash = GENESIS_HASH;

  specs.forEach((spec, idx) => {
    const seq = idx + 1;
    const hash = computeEventHash({
      prev_hash: prevHash,
      seq,
      ...spec,
    });
    chain.push({
      seq,
      prev_hash: prevHash,
      hash,
      ...spec,
    });
    prevHash = hash;
  });

  return chain;
}

describe("event ledger hash chain", () => {
  it("serializes JSON canonically regardless of object key order", () => {
    expect(canonicalJson({ b: 2, a: { d: 4, c: 3 } })).toBe(
      canonicalJson({ a: { c: 3, d: 4 }, b: 2 }),
    );
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
  });

  it("verifies an empty chain and a full lifecycle chain", () => {
    expect(verifyEventChain([]).valid).toBe(true);

    const chain = buildValidChain();
    const res = verifyEventChain(chain);
    expect(res.valid).toBe(true);
    expect(res.eventCount).toBe(6);
    expect(res.brokenAtSeq).toBeNull();
  });

  it("remains valid after Postgres timestamptz (+00:00) and jsonb key reordering", () => {
    const chain = buildValidChain();
    const event4 = chain[3];
    if (!event4) throw new Error("Missing test event");
    chain[3] = {
      ...event4,
      created_at: "2026-12-18T10:12:00+00:00",
      payload: { amount_kobo: 2500000, verdict: "VERIFIED" },
    };
    expect(verifyEventChain(chain).valid).toBe(true);
  });

  it("detects tampered payload", () => {
    const chain = buildValidChain();
    const target = chain[0];
    if (!target) throw new Error("Missing event");
    chain[0] = { ...target, payload: { total_kobo: 100, item_count: 2 } };
    const res = verifyEventChain(chain);
    expect(res.valid).toBe(false);
    expect(res.brokenAtSeq).toBe(1);
  });

  it("detects tampered actor, type, timestamp, and evidence hash", () => {
    const actorChain = buildValidChain();
    actorChain[1] = { ...actorChain[1]!, actor: "seller" };
    expect(verifyEventChain(actorChain).valid).toBe(false);

    const typeChain = buildValidChain();
    typeChain[3] = { ...typeChain[3]!, type: "PAYMENT_SUSPICIOUS" };
    expect(verifyEventChain(typeChain).valid).toBe(false);

    const tsChain = buildValidChain();
    tsChain[4] = { ...tsChain[4]!, created_at: "2026-12-18T11:00:01.000Z" };
    expect(verifyEventChain(tsChain).valid).toBe(false);

    const evidenceChain = buildValidChain();
    evidenceChain[2] = { ...evidenceChain[2]!, evidence_hash: "b".repeat(64) };
    expect(verifyEventChain(evidenceChain).valid).toBe(false);
  });

  it("detects broken genesis hash, broken prev_hash link, deleted middle event, duplicate seq, and reordered events", () => {
    const badGenesis = buildValidChain();
    badGenesis[0] = { ...badGenesis[0]!, prev_hash: "f".repeat(64) };
    expect(verifyEventChain(badGenesis).valid).toBe(false);

    const badPrev = buildValidChain();
    badPrev[2] = { ...badPrev[2]!, prev_hash: "c".repeat(64) };
    expect(verifyEventChain(badPrev).valid).toBe(false);
    expect(verifyEventChain(badPrev).brokenAtSeq).toBe(3);

    const deletedMiddle = buildValidChain();
    deletedMiddle.splice(2, 1);
    expect(verifyEventChain(deletedMiddle).valid).toBe(false);

    const dupSeq = buildValidChain();
    dupSeq[2] = { ...dupSeq[2]!, seq: 2 };
    expect(verifyEventChain(dupSeq).valid).toBe(false);

    const swapped = buildValidChain();
    const tmp = swapped[1]!;
    swapped[1] = swapped[2]!;
    swapped[2] = tmp;
    expect(verifyEventChain(swapped).valid).toBe(false);
  });
});

describe("deal state machine", () => {
  it("allows the full happy path lifecycle", () => {
    expect(resolveTransition(null, "DEAL_CREATED", "seller").nextStatus).toBe(
      "DEAL_CREATED",
    );
    expect(
      resolveTransition("DEAL_CREATED", "TERMS_CONFIRMED", "buyer").nextStatus,
    ).toBe("TERMS_CONFIRMED");
    expect(
      resolveTransition("TERMS_CONFIRMED", "PAYMENT_REPORTED", "buyer").nextStatus,
    ).toBe("PAYMENT_REPORTED");
    expect(
      resolveTransition("PAYMENT_REPORTED", "PAYMENT_VERIFIED", "system").nextStatus,
    ).toBe("PAYMENT_VERIFIED");
    expect(
      resolveTransition("PAYMENT_VERIFIED", "DISPATCHED", "seller").nextStatus,
    ).toBe("DISPATCHED");
    expect(
      resolveTransition("DISPATCHED", "DELIVERED", "buyer").nextStatus,
    ).toBe("DELIVERED");
  });

  it("supports delayed alert retry and seller manual delivery confirmation", () => {
    expect(
      resolveTransition("PAYMENT_REPORTED", "PAYMENT_NOT_FOUND", "system").nextStatus,
    ).toBe("PAYMENT_NOT_FOUND");
    expect(
      resolveTransition("PAYMENT_NOT_FOUND", "PAYMENT_VERIFIED", "seller").nextStatus,
    ).toBe("PAYMENT_VERIFIED");
    expect(
      resolveTransition("DISPATCHED", "DELIVERED", "seller").nextStatus,
    ).toBe("DELIVERED");
  });

  it("supports re-upload and re-verification after SUSPICIOUS", () => {
    expect(
      resolveTransition("PAYMENT_REPORTED", "PAYMENT_SUSPICIOUS", "system").nextStatus,
    ).toBe("PAYMENT_SUSPICIOUS");
    expect(
      resolveTransition("PAYMENT_SUSPICIOUS", "PAYMENT_REPORTED", "buyer").nextStatus,
    ).toBe("PAYMENT_REPORTED");
    expect(
      resolveTransition("PAYMENT_REPORTED", "PAYMENT_VERIFIED", "seller").nextStatus,
    ).toBe("PAYMENT_VERIFIED");
  });

  it("blocks DISPATCHED before PAYMENT_VERIFIED", () => {
    const blockedStates: DealStatus[] = [
      "DEAL_CREATED",
      "TERMS_CONFIRMED",
      "PAYMENT_REPORTED",
      "PAYMENT_NOT_FOUND",
      "PAYMENT_SUSPICIOUS",
    ];
    for (const status of blockedStates) {
      expect(() => resolveTransition(status, "DISPATCHED", "seller")).toThrow(
        InvalidTransitionError,
      );
    }
  });

  it("allows explicit DISPATCH_OVERRIDE by seller only when a reason is logged", () => {
    expect(
      resolveTransition("PAYMENT_SUSPICIOUS", "DISPATCH_OVERRIDE", "seller", {
        reason: "Confirmed cash received in store",
      }).nextStatus,
    ).toBe("DISPATCHED");

    expect(() =>
      resolveTransition("PAYMENT_SUSPICIOUS", "DISPATCH_OVERRIDE", "seller", {}),
    ).toThrow(InvalidTransitionError);

    expect(() =>
      resolveTransition("PAYMENT_SUSPICIOUS", "DISPATCH_OVERRIDE", "buyer", {
        reason: "Please send it",
      }),
    ).toThrow(InvalidTransitionError);
  });

  it("enforces actor permissions and terminal DELIVERED state", () => {
    expect(() =>
      resolveTransition("DEAL_CREATED", "TERMS_CONFIRMED", "seller"),
    ).toThrow(InvalidTransitionError);
    expect(() =>
      resolveTransition("PAYMENT_REPORTED", "PAYMENT_VERIFIED", "buyer"),
    ).toThrow(InvalidTransitionError);
    expect(() =>
      resolveTransition("PAYMENT_VERIFIED", "DISPATCHED", "buyer"),
    ).toThrow(InvalidTransitionError);
    expect(() =>
      resolveTransition("DELIVERED", "PAYMENT_VERIFIED", "seller"),
    ).toThrow(InvalidTransitionError);
    expect(() =>
      resolveTransition("DELIVERED", "DISPATCHED", "seller"),
    ).toThrow(InvalidTransitionError);
  });
});
