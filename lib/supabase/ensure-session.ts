"use client";

import { createClient } from "./client";

export type EnsureSessionResult =
  | { ok: true; created: boolean }
  | { ok: false; error: "rate_limited" | "failed" };

// Auth error codes meaning "this session's user no longer exists on the server".
const GONE = new Set(["user_not_found", "session_not_found", "bad_jwt"]);

/**
 * Makes sure this browser has a passport (Supabase anonymous user). Runs in the
 * browser on purpose: Supabase rate-limits anonymous sign-ins per IP, and from
 * the server every visitor would share Vercel's IP.
 *
 * A stored session whose user was deleted on the server is replaced. A network
 * error never discards the passport (the visitor may just be offline).
 */
export async function ensureVisitorSession(): Promise<EnsureSessionResult> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session) {
    const { error } = await supabase.auth.getUser();
    if (!error) return { ok: true, created: false };
    if (!GONE.has(error.code ?? "")) return { ok: true, created: false };
    await supabase.auth.signOut({ scope: "local" });
  }

  const { error } = await supabase.auth.signInAnonymously();
  if (error) {
    return {
      ok: false,
      error: error.status === 429 ? "rate_limited" : "failed",
    };
  }
  return { ok: true, created: true };
}
