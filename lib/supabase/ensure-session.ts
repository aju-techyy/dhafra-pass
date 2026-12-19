"use client";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { createClient } from "./client";
import { keepSessionCookie } from "./keep-session-cookie";

export type EnsureSessionResult =
  | { ok: true; created: boolean }
  | { ok: false; error: "rate_limited" | "failed" | "offline" };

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
    error: sessionError,
  } = await supabase.auth.getSession();

  if (session) {
    const { error } = await supabase.auth.getUser();
    if (!error) return { ok: true, created: false };
    if (!GONE.has(error.code ?? "")) return { ok: true, created: false };
    await supabase.auth.signOut({ scope: "local" });
  }

  // The stored session couldn't be refreshed because the network dropped. The
  // passport still exists, so never start a new one over it.
  if (!session && isAuthRetryableFetchError(sessionError)) {
    return { ok: false, error: "offline" };
  }

  const { error } = await supabase.auth.signInAnonymously();
  if (error) {
    if (isAuthRetryableFetchError(error) && error.status !== 429)
      return { ok: false, error: "offline" };
    return {
      ok: false,
      error: error.status === 429 ? "rate_limited" : "failed",
    };
  }
  // Not waited for: the visitor is collecting a stamp, and phone-setup.tsx does
  // it again on the next page if this one got lost.
  void keepSessionCookie();
  return { ok: true, created: true };
}
