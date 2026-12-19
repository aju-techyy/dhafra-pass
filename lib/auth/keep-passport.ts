"use client";

import type { AuthError } from "@supabase/supabase-js";
import { ensureVisitorSession } from "@/lib/supabase/ensure-session";
import { createClient } from "@/lib/supabase/client";
import { KEEP_COOKIE } from "./keep-options";

export type KeepResult =
  | { ok: true }
  | {
      ok: false;
      error: "taken" | "unknown_email" | "limit" | "invalid" | "failed";
    };

const callbackUrl = () => `${window.location.origin}/api/auth/callback`;

/** Remembers that THIS browser asked, so its stamps can be joined on return. */
function markRequested() {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${KEEP_COOKIE}=1; path=/; max-age=3600; samesite=lax${secure}`;
}

function toResult(error: AuthError | null): KeepResult {
  if (!error) return { ok: true };
  switch (error.code) {
    case "email_exists":
    case "identity_already_exists":
      return { ok: false, error: "taken" };
    case "otp_disabled":
    case "user_not_found":
    case "signup_disabled":
      return { ok: false, error: "unknown_email" };
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return { ok: false, error: "limit" };
    case "email_address_invalid":
    case "validation_failed":
      return { ok: false, error: "invalid" };
    default:
      console.error("keep passport", error.code, error.message);
      return { ok: false, error: "failed" };
  }
}

/** Links an email to this passport: same user, same stamps. */
export async function linkEmail(email: string): Promise<KeepResult> {
  const session = await ensureVisitorSession();
  if (!session.ok) return { ok: false, error: "failed" };
  markRequested();
  const { error } = await createClient().auth.updateUser(
    { email },
    { emailRedirectTo: callbackUrl() },
  );
  return toResult(error);
}

/** Sends a link that opens an existing passport on this phone. */
export async function emailPassportLink(email: string): Promise<KeepResult> {
  markRequested();
  const { error } = await createClient().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: callbackUrl(), shouldCreateUser: false },
  });
  return toResult(error);
}

/** Leaves for Google, then comes back to /api/auth/callback. */
export async function continueWithGoogle(
  mode: "link" | "open",
): Promise<KeepResult> {
  markRequested();
  const auth = createClient().auth;
  const options = { redirectTo: callbackUrl() };
  const { error } =
    mode === "link"
      ? await auth.linkIdentity({ provider: "google", options })
      : await auth.signInWithOAuth({ provider: "google", options });
  return toResult(error);
}
