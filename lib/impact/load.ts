import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicSupabaseEnv } from "@/lib/env";
import { parseBoard, type ImpactBoardData } from "./board";

/**
 * A client without anyone's session: the board is public, and one left open for
 * days must not depend on a passport.
 */
export function createImpactClient(): SupabaseClient {
  const { url, publishableKey } = publicSupabaseEnv();
  return createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: "dp-impact",
    },
  });
}

/** sample: true or false picks the numbers; null = real ones once there are any. */
export async function loadBoard(
  client: SupabaseClient,
  sample: boolean | null,
): Promise<ImpactBoardData | null> {
  const { data, error } = await client.rpc("impact_board", {
    p_sample: sample,
  });
  if (error) {
    console.error("loadBoard", error.message);
    return null;
  }
  return parseBoard(data);
}
