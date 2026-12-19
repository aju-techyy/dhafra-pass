"use client";

/**
 * Safari deletes cookies written by scripts after 7 days, and the passport lives
 * in one. The server writes the same cookie again so it lasts. Best effort.
 */
export async function keepSessionCookie(): Promise<void> {
  try {
    await fetch("/api/auth/keep-cookie", {
      method: "POST",
      keepalive: true, // finishes even if the page changes meanwhile
      signal: AbortSignal.timeout(4_000),
    });
  } catch {
    // Offline: the next visit tries again.
  }
}
