/**
 * Stamp claim logic (BUILD_SPEC §3.3). Pure: all I/O goes through `ClaimRepo`,
 * so the rules are unit-tested without a database.
 */
import {
  candidateSteps,
  checkWindow,
  computeDigits,
  computeMac,
  constantTimeEqual,
  parseManualCode,
  parsePayload,
} from "@/lib/crypto/stamp-code";
import type { EarnedAchievement, EarnedCollection } from "@/lib/data/types";
import { levelFor, type Level } from "@/lib/progress/levels";
import { dubaiDay } from "@/lib/time/dubai";

export const RATE_LIMIT_MAX = 20;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const OFFLINE_DAILY_LIMIT = 5;

export type ClaimHost = {
  id: string;
  shortId: string;
  slug: string;
  status: string;
  townId: string;
  secret: string;
};

export type StoredStamp = {
  id: string;
  hostId: string;
  stampDay: string;
  eventId: string | null;
  verification: "online" | "offline";
};

export interface ClaimRepo {
  countRecentAttempts(visitorId: string, sinceMs: number): Promise<number>;
  recordAttempt(visitorId: string): Promise<void>;
  findHostByShortId(shortId: string): Promise<ClaimHost | null>;
  isManager(visitorId: string, hostId: string): Promise<boolean>;
  countOfflineStampsOnDay(visitorId: string, day: string): Promise<number>;
  findStamp(
    visitorId: string,
    hostId: string,
    day: string,
  ): Promise<StoredStamp | null>;
  findEventId(atMs: number, townId: string): Promise<string | null>;
  /** Inserts; returns null if the (visitor, host, day) stamp already exists. */
  insertStamp(input: {
    visitorId: string;
    hostId: string;
    eventId: string | null;
    step: number;
    scannedAtMs: number;
    verification: "online" | "offline";
  }): Promise<StoredStamp | null>;
  visitorStats(
    visitorId: string,
  ): Promise<{ distinctHosts: number; eventsAttended: number }>;
  /** Stores newly completed collections/achievements and returns them. */
  recordProgress(visitorId: string): Promise<{
    collections: EarnedCollection[];
    achievements: EarnedAchievement[];
  }>;
}

export type ClaimInput =
  | { kind: "payload"; payload: string; scannedAtMs?: number }
  | { kind: "manual"; code: string };

export type ClaimError =
  | "invalid_code"
  | "unknown_host"
  | "own_stamp"
  | "rate_limited"
  | "offline_limit"
  | "expired"
  | "not_yet_valid"
  | "future_scan"
  | "too_old";

export type NewlyEarned = {
  collections: EarnedCollection[];
  achievements: EarnedAchievement[];
  level: Level | null;
};

const NOTHING_EARNED: NewlyEarned = {
  collections: [],
  achievements: [],
  level: null,
};

export type ClaimSuccess = {
  ok: true;
  duplicate: boolean;
  stamp: StoredStamp;
  hostSlug: string;
  newlyEarned: NewlyEarned;
};

export type ClaimResult = ClaimSuccess | { ok: false; error: ClaimError };

export async function claimStamp(
  repo: ClaimRepo,
  visitorId: string,
  input: ClaimInput,
  nowMs: number,
): Promise<ClaimResult> {
  // 1. Format
  const parsed =
    input.kind === "payload"
      ? parsePayload(input.payload)
      : parseManualCode(input.code);
  if (!parsed) return { ok: false, error: "invalid_code" };

  // Rate limit (counts every well-formed attempt, valid or not)
  const recent = await repo.countRecentAttempts(
    visitorId,
    nowMs - RATE_LIMIT_WINDOW_MS,
  );
  if (recent >= RATE_LIMIT_MAX) return { ok: false, error: "rate_limited" };
  await repo.recordAttempt(visitorId);

  // Host must exist and be approved
  const host = await repo.findHostByShortId(parsed.shortId);
  if (!host || host.status !== "approved")
    return { ok: false, error: "unknown_host" };

  // 2. MAC (constant-time) + 3/4. time window
  let step: number;
  let verification: "online" | "offline";
  let scannedAtMs: number;

  if (input.kind === "payload" && "mac" in parsed) {
    const expected = await computeMac(host.secret, host.id, parsed.step);
    if (!constantTimeEqual(expected, parsed.mac))
      return { ok: false, error: "invalid_code" };
    const window = checkWindow(parsed.step, nowMs, input.scannedAtMs);
    if (!window.ok) return { ok: false, error: window.reason };
    step = parsed.step;
    verification = window.verification;
    scannedAtMs = window.scannedAtMs;
  } else if ("digits" in parsed) {
    // Manual codes are always live: try every step in the online window.
    let matched: number | null = null;
    for (const s of candidateSteps(nowMs)) {
      const digits = await computeDigits(host.secret, host.id, s);
      if (constantTimeEqual(digits, parsed.digits)) matched = s;
    }
    if (matched === null) return { ok: false, error: "invalid_code" };
    step = matched;
    verification = "online";
    scannedAtMs = nowMs;
  } else {
    return { ok: false, error: "invalid_code" };
  }

  // Hosts can't stamp their own passport
  if (await repo.isManager(visitorId, host.id))
    return { ok: false, error: "own_stamp" };

  const day = dubaiDay(scannedAtMs);

  // 5. One stamp per visitor × host × day: a repeat returns the existing stamp
  const existing = await repo.findStamp(visitorId, host.id, day);
  if (existing) return success(existing, host.slug, true, NOTHING_EARNED);

  if (verification === "offline") {
    const offlineToday = await repo.countOfflineStampsOnDay(visitorId, day);
    if (offlineToday >= OFFLINE_DAILY_LIMIT)
      return { ok: false, error: "offline_limit" };
  }

  // 7. Event edition
  const eventId = await repo.findEventId(scannedAtMs, host.townId);

  const before = await repo.visitorStats(visitorId);
  const inserted = await repo.insertStamp({
    visitorId,
    hostId: host.id,
    eventId,
    step,
    scannedAtMs,
    verification,
  });
  if (!inserted) {
    // Lost a race with a parallel claim of the same stamp: return that one.
    const raced = await repo.findStamp(visitorId, host.id, day);
    if (raced) return success(raced, host.slug, true, NOTHING_EARNED);
    return { ok: false, error: "invalid_code" };
  }

  // 8. Progress. The stamp is already saved, so a problem here must never turn
  // the claim into an error: anything missed is picked up by the next claim.
  const [after, progress] = await Promise.all([
    repo.visitorStats(visitorId),
    repo.recordProgress(visitorId).catch((e) => {
      console.error("recordProgress", e);
      return { collections: [], achievements: [] };
    }),
  ]);
  const levelBefore = levelFor(before.distinctHosts, before.eventsAttended);
  const levelAfter = levelFor(after.distinctHosts, after.eventsAttended);
  return success(inserted, host.slug, false, {
    ...progress,
    level: levelAfter !== levelBefore ? levelAfter : null,
  });
}

function success(
  stamp: StoredStamp,
  hostSlug: string,
  duplicate: boolean,
  newlyEarned: NewlyEarned,
): ClaimSuccess {
  return {
    ok: true,
    duplicate,
    stamp,
    hostSlug,
    newlyEarned,
  };
}
