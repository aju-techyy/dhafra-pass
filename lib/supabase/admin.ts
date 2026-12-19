import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicSupabaseEnv } from "@/lib/env";
import { quickFetch } from "./quick-fetch";

/**
 * Service-role client (secret key `sb_secret_...`). Bypasses RLS.
 * Server-only: never import from a Client Component. Use only after the
 * caller's identity and permissions have been checked.
 */
export function createAdminClient(): SupabaseClient {
  const { url } = publicSupabaseEnv();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error(
      "Missing environment variable SUPABASE_SECRET_KEY (server only).",
    );
  }
  return createSupabaseClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: quickFetch },
  });
}
