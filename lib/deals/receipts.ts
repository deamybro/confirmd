import { generatePublicToken } from "@/lib/security/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/types/database";

type ReceiptRow = Database["public"]["Tables"]["receipts"]["Row"];

/**
 * Creates a receipt row with its own 128-bit public token for a verified deal,
 * or returns the existing receipt if one already exists.
 */
export async function ensureReceiptForDeal(dealId: string): Promise<ReceiptRow> {
  const admin = createSupabaseAdminClient();

  const { data: existing, error: selectErr } = await admin
    .from("receipts")
    .select("*")
    .eq("deal_id", dealId)
    .maybeSingle();

  if (selectErr) {
    throw new Error(`Failed reading receipt: ${selectErr.message}`);
  }
  if (existing) {
    return existing;
  }

  const { data: created, error: insertErr } = await admin
    .from("receipts")
    .insert({
      deal_id: dealId,
      public_token: generatePublicToken(),
    })
    .select("*")
    .single();

  if (insertErr || !created) {
    // Handle concurrent creation cleanly.
    const { data: retryRow } = await admin
      .from("receipts")
      .select("*")
      .eq("deal_id", dealId)
      .maybeSingle();
    if (retryRow) return retryRow;
    throw new Error(`Failed creating receipt: ${insertErr?.message ?? "unknown"}`);
  }

  return created;
}
