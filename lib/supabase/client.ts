"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicSupabaseEnv } from "@/lib/env";

let browserClient: SupabaseClient | undefined;

/** Browser client. Session lives in cookies (never localStorage) via @supabase/ssr. */
export function createClient(): SupabaseClient {
  if (browserClient) return browserClient;
  const { url, publishableKey } = publicSupabaseEnv();
  browserClient = createBrowserClient(url, publishableKey);
  return browserClient;
}
