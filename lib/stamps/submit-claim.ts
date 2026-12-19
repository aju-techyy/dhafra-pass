"use client";

import { checkWindow, parsePayload } from "@/lib/crypto/stamp-code";
import {
  listClaims,
  failClaim,
  queueClaim,
  removeClaim,
} from "@/lib/offline/claim-queue";
import { ensureVisitorSession } from "@/lib/supabase/ensure-session";
import {
  readClaimResponse,
  type ClaimDone,
  type ClaimOutcome,
} from "./claim-outcome";

export type ClaimSource = { payload: string } | { code: string };

/** On weak signal, stop waiting after this and keep the scan for later. */
const PATIENCE_MS = 12_000;

async function send(
  source: ClaimSource,
  scannedAt: number,
): Promise<ClaimOutcome> {
  // Without this, an expired session makes Supabase retry for up to 30 s.
  if (!navigator.onLine) return { kind: "retry", error: "network" };

  const timeout = AbortSignal.timeout(PATIENCE_MS);
  const gaveUp = new Promise<never>((_, reject) =>
    timeout.addEventListener("abort", () => reject(new Error("timeout"))),
  );
  try {
    const session = await Promise.race([ensureVisitorSession(), gaveUp]);
    if (!session.ok) {
      return {
        kind: "retry",
        error:
          session.error === "failed"
            ? "no_session"
            : session.error === "offline"
              ? "network"
              : session.error,
      };
    }
    const res = await fetch("/api/stamps/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        "payload" in source ? { ...source, scannedAt } : source,
      ),
      signal: timeout,
    });
    const body = await res.json().catch(() => null);
    return readClaimResponse(res.status, body, scannedAt, Date.now());
  } catch {
    return { kind: "retry", error: "network" };
  }
}

export type SubmitResult =
  | { kind: "done"; done: ClaimDone }
  | { kind: "queued" }
  | { kind: "error"; error: string };

/** Claims a stamp now, or keeps the scan on the phone if there's no signal. */
export async function submitClaim(
  source: ClaimSource,
  scannedAt: number,
): Promise<SubmitResult> {
  const outcome = await send(source, scannedAt);
  if (outcome.kind !== "retry") return outcome;
  // Typed codes are only valid live, so they can't wait for signal.
  if (outcome.error !== "network" || !("payload" in source))
    return { kind: "error", error: outcome.error };

  const parsed = parsePayload(source.payload);
  if (!parsed) return { kind: "error", error: "invalid_code" };
  // Don't promise a stamp for a code that was already old when scanned.
  const window = checkWindow(parsed.step, scannedAt, scannedAt);
  if (!window.ok) return { kind: "error", error: window.reason };
  try {
    await queueClaim(source.payload, scannedAt);
    return { kind: "queued" };
  } catch {
    return { kind: "error", error: "network" };
  }
}

let running: Promise<ClaimDone[]> | null = null;

/** Sends every waiting scan. Returns the stamps that made it into the passport. */
export function syncQueuedClaims(): Promise<ClaimDone[]> {
  running ??= (async () => {
    const synced: ClaimDone[] = [];
    const waiting = (await listClaims()).filter((c) => c.status === "waiting");
    for (const claim of waiting) {
      const outcome = await send({ payload: claim.payload }, claim.scannedAt);
      if (outcome.kind === "retry") break; // still no signal: try again later
      if (outcome.kind === "done") {
        synced.push(outcome.done);
        await removeClaim(claim.id);
      } else {
        await failClaim(claim, outcome.error);
      }
    }
    return synced;
  })()
    .catch(() => [])
    .finally(() => {
      running = null;
    });
  return running;
}
