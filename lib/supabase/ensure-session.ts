"use client";

import { createClient } from "./client";

export type EnsureSessionResult =
  | { ok: true; created: boolean }
  | { ok: false; error: "rate_limited" | "failed" };

/**
 * Makes sure this browser has a passport (Supabase anonymous user). Runs in the
 * browser on purpose: Supabase rate-limits anonymous sign-ins per IP, and from
 * the server every visitor would share Vercel's IP.
 */
export async function ensureVisitorSession(): Promise<EnsureSessionResult> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) return { ok: true, created: false };

  const { error } = await supabase.auth.signInAnonymously();
  if (error) {
    return {
      ok: false,
      error: error.status === 429 ? "rate_limited" : "failed",
    };
  }
  return { ok: true, created: true };
}
