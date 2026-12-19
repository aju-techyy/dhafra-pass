import "server-only";

import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { visitorCodeSecret } from "@/lib/crypto/visitor-code";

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

/** Rate-limit key for this network. The address itself is never stored. */
export async function networkKey(action: string): Promise<string> {
  const forwarded = (await headers()).get("x-forwarded-for") ?? "unknown";
  const hash = createHmac("sha256", visitorCodeSecret())
    .update(`${action}|${forwarded.split(",")[0].trim()}`)
    .digest("hex");
  return `${action}:${hash.slice(0, 32)}`;
}
