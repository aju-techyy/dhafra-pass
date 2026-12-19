"use client";

/**
 * Wakes the server up while the visitor points their camera: after a quiet time
 * the first request takes about two seconds longer. Best effort.
 */
export function warmUpClaims(): void {
  if (navigator.onLine)
    void fetch("/api/stamps/claim", { cache: "no-store" }).catch(
      () => undefined,
    );
}
