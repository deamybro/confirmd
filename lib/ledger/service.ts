import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database, DealStatus, EventActor, Json } from "@/lib/types/database";
import {
  GENESIS_HASH,
  computeEventHash,
  sha256Hex,
  verifyEventChain,
  type ChainVerificationResult,
} from "./hash";
import { resolveTransition, type DealEventType } from "./state-machine";

type DealEventRow = Database["public"]["Tables"]["deal_events"]["Row"];

export type AppendEventOptions = {
  evidenceHash?: string | null;
  createdAt?: string;
  maxRetries?: number;
};

const MAX_DEFAULT_RETRIES = 3;
const SCREENSHOT_BUCKET = "payment-screenshots";

async function resolveEvidenceHash(
  evidencePath: string | null,
  explicitHash?: string | null,
): Promise<string | null> {
  if (explicitHash !== undefined) return explicitHash;
  if (!evidencePath) return null;

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.storage
    .from(SCREENSHOT_BUCKET)
    .download(evidencePath);

  if (error || !data) {
    throw new Error(
      `Could not read evidence object "${evidencePath}" for hashing: ${error?.message ?? "empty object"}`,
    );
  }

  const buffer = new Uint8Array(await data.arrayBuffer());
  return sha256Hex(buffer);
}

/**
 * Appends a hash-chained event inside a single Postgres transaction via
 * public.append_deal_event(), enforcing the deal state machine and retrying
 * automatically if a concurrent write advances the chain head (40001).
 */
export async function appendEvent(
  dealId: string,
  type: DealEventType,
  actor: EventActor,
  payload: Record<string, Json | undefined> = {},
  evidencePath: string | null = null,
  options: AppendEventOptions = {},
): Promise<DealEventRow> {
  const supabase = createSupabaseAdminClient();
  const maxRetries = options.maxRetries ?? MAX_DEFAULT_RETRIES;
  const evidenceHash = await resolveEvidenceHash(
    evidencePath,
    options.evidenceHash,
  );

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const [{ data: deal, error: dealErr }, { data: lastEvent, error: lastErr }] =
      await Promise.all([
        supabase.from("deals").select("id, status").eq("id", dealId).single(),
        supabase
          .from("deal_events")
          .select("seq, hash")
          .eq("deal_id", dealId)
          .order("seq", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

    if (dealErr || !deal) {
      throw new Error(`Deal "${dealId}" not found: ${dealErr?.message ?? ""}`);
    }
    if (lastErr) {
      throw new Error(`Failed reading event ledger head: ${lastErr.message}`);
    }

    const lastSeq = lastEvent?.seq ?? 0;
    const prevHash = lastEvent?.hash ?? GENESIS_HASH;
    const currentStatus: DealStatus | null =
      lastSeq === 0 && type === "DEAL_CREATED" ? null : deal.status;

    const { nextStatus } = resolveTransition(currentStatus, type, actor, payload);

    const seq = lastSeq + 1;
    const createdAt = options.createdAt
      ? new Date(options.createdAt).toISOString()
      : new Date().toISOString();

    const hash = computeEventHash({
      prev_hash: prevHash,
      seq,
      type,
      actor,
      payload,
      created_at: createdAt,
      evidence_hash: evidenceHash,
    });

    const { data: inserted, error: rpcError } = await supabase.rpc(
      "append_deal_event",
      {
        p_deal_id: dealId,
        p_seq: seq,
        p_prev_hash: prevHash,
        p_type: type,
        p_actor: actor,
        p_payload: payload,
        p_evidence_path: evidencePath,
        p_evidence_hash: evidenceHash,
        p_hash: hash,
        p_created_at: createdAt,
        p_new_status: nextStatus,
      },
    );

    if (!rpcError && inserted) {
      return inserted;
    }

    if (rpcError?.code === "40001" && attempt < maxRetries) {
      continue;
    }

    throw new Error(
      `Failed appending event "${type}" to deal "${dealId}": ${rpcError?.message ?? "no row returned"}`,
    );
  }

  throw new Error(`Exhausted retries appending event "${type}" to deal "${dealId}".`);
}

/**
 * Fetches all events for a deal ordered by seq and verifies the full hash chain.
 */
export async function verifyChain(
  dealId: string,
): Promise<ChainVerificationResult> {
  const supabase = createSupabaseAdminClient();
  const { data: events, error } = await supabase
    .from("deal_events")
    .select(
      "id, deal_id, seq, type, actor, payload, evidence_path, evidence_hash, prev_hash, hash, created_at",
    )
    .eq("deal_id", dealId)
    .order("seq", { ascending: true });

  if (error) {
    throw new Error(`Failed loading deal events for verification: ${error.message}`);
  }

  return verifyEventChain(events ?? []);
}
