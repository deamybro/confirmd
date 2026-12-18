import { createClient } from "@supabase/supabase-js";
import { getServerSupabaseAdminEnv } from "@/lib/env";
import type { Database } from "@/lib/types/database";

/**
 * Service-role client for server-only operations (token-validated buyer routes,
 * append-only event ledger writes, and storage uploads).
 * Never import this module into Client Components.
 */
export function createSupabaseAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createSupabaseAdminClient must only run on the server.");
  }

  const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } =
    getServerSupabaseAdminEnv();

  return createClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
