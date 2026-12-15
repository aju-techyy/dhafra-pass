"use client";

import { createClient } from "./client";

/**
 * After a sign-in, poll until the session cookie is readable (a few tries,
 * ~150 ms apart) so the next full page load isn't redirected to login.
 */
export async function waitForSession(
  tries = 10,
  delayMs = 150,
): Promise<boolean> {
  const supabase = createClient();
  for (let i = 0; i < tries; i++) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) return true;
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return false;
}
