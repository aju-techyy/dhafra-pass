import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/** Counts one use of `key`; false once it was used `max` times in the window. */
export async function takeAttempt(
  admin: SupabaseClient,
  key: string,
  max: number,
  windowSeconds: number,
): Promise<boolean> {
  const { data, error } = await admin.rpc("take_attempt", {
    p_key: key,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new Error(`takeAttempt: ${error.message}`);
  return data === true;
}
