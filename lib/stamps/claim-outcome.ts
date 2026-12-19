import type { StampView } from "@/lib/data/types";
import type { NewlyEarned } from "./claim-service";

/** What POST /api/stamps/claim returns when the stamp is in the passport. */
export type ClaimDone = {
  stamp: StampView;
  duplicate: boolean;
  isFirst: boolean;
  needsName: boolean;
  isAnonymous: boolean;
  newlyEarned: NewlyEarned;
  /** The host's story this stamp leads to; null if they have none yet. */
  story: { id: string; hasAudio: boolean } | null;
};

export type ClaimOutcome =
  | { kind: "done"; done: ClaimDone }
  /** Nothing wrong with the scan: send it again later. */
  | { kind: "retry"; error: "network" | "rate_limited" | "no_session" }
  | { kind: "error"; error: string };

const FINAL_ERRORS = new Set([
  "expired",
  "not_yet_valid",
  "future_scan",
  "too_old",
  "invalid_code",
  "unknown_host",
  "own_stamp",
  "offline_limit",
]);

/**
 * Between the live rule (up to 60 s) and the offline rule (after 60 s) a good
 * scan can look expired. Sending it again once it counts as offline settles it.
 */
const GREY_ZONE_MS = 90_000;

export function readClaimResponse(
  status: number,
  body: unknown,
  scannedAt: number,
  now: number,
): ClaimOutcome {
  const b = (body ?? {}) as Record<string, unknown>;
  if (status === 200 && b.ok === true && b.stamp) {
    const earned = b.newlyEarned as Partial<NewlyEarned> | undefined;
    const story = b.story as Partial<ClaimDone["story"]> | undefined;
    return {
      kind: "done",
      done: {
        stamp: b.stamp as StampView,
        duplicate: b.duplicate === true,
        isFirst: b.isFirst === true,
        needsName: b.needsName === true,
        isAnonymous: b.isAnonymous === true,
        newlyEarned: {
          collections: earned?.collections ?? [],
          achievements: earned?.achievements ?? [],
          level: earned?.level ?? null,
        },
        story: story?.id
          ? { id: story.id, hasAudio: story.hasAudio === true }
          : null,
      },
    };
  }
  if (status >= 500) return { kind: "retry", error: "network" };
  if (b.error === "rate_limited" || b.error === "no_session")
    return { kind: "retry", error: b.error };
  if (b.error === "expired" && now - scannedAt > 20_000) {
    if (now - scannedAt < GREY_ZONE_MS)
      return { kind: "retry", error: "network" };
  }
  return {
    kind: "error",
    error:
      typeof b.error === "string" && FINAL_ERRORS.has(b.error)
        ? b.error
        : "unknown",
  };
}
