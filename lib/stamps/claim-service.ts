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
  type ParsedManualCode,
  type ParsedPayload,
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

  const [recent, host] = await Promise.all([
    repo.countRecentAttempts(visitorId, nowMs - RATE_LIMIT_WINDOW_MS),
    repo.findHostByShortId(parsed.shortId),
  ]);
  // Rate limit (counts every well-formed attempt, valid or not)
  if (recent >= RATE_LIMIT_MAX) return { ok: false, error: "rate_limited" };

  const code = await checkCode(host, parsed, input, nowMs);
  if (!code.ok) {
    await repo.recordAttempt(visitorId);
    return code;
  }
  const { step, verification, scannedAtMs } = code;
  const day = dubaiDay(scannedAtMs);

  // Everything else that has to be known first, asked at the same time: each
  // question is a trip to the database, and the visitor is waiting.
  const [isManager, existing, offlineToday, eventId, before] =
    await Promise.all([
      repo.isManager(visitorId, code.host.id),
      repo.findStamp(visitorId, code.host.id, day),
      verification === "offline"
        ? repo.countOfflineStampsOnDay(visitorId, day)
        : 0,
      repo.findEventId(scannedAtMs, code.host.townId), // 7. Event edition
      repo.visitorStats(visitorId),
      repo.recordAttempt(visitorId),
    ]);

  // Hosts can't stamp their own passport
  if (isManager) return { ok: false, error: "own_stamp" };

  // 5. One stamp per visitor × host × day: a repeat returns the existing stamp
  if (existing) return success(existing, code.host.slug, true, NOTHING_EARNED);

  if (offlineToday >= OFFLINE_DAILY_LIMIT)
    return { ok: false, error: "offline_limit" };

  const inserted = await repo.insertStamp({
    visitorId,
    hostId: code.host.id,
    eventId,
    step,
    scannedAtMs,
    verification,
  });
  if (!inserted) {
    // Lost a race with a parallel claim of the same stamp: return that one.
    const raced = await repo.findStamp(visitorId, code.host.id, day);
    if (raced) return success(raced, code.host.slug, true, NOTHING_EARNED);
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
  return success(inserted, code.host.slug, false, {
    ...progress,
    level: levelAfter !== levelBefore ? levelAfter : null,
  });
}

type CheckedCode =
  | {
      ok: true;
      host: ClaimHost;
      step: number;
      verification: "online" | "offline";
      scannedAtMs: number;
    }
  | { ok: false; error: ClaimError };

/** The host exists and is approved, and this is their code for that moment. */
async function checkCode(
  host: ClaimHost | null,
  parsed: ParsedPayload | ParsedManualCode,
  input: ClaimInput,
  nowMs: number,
): Promise<CheckedCode> {
  if (!host || host.status !== "approved")
    return { ok: false, error: "unknown_host" };

  // 2. MAC (constant-time) + 3/4. time window
  if (input.kind === "payload" && "mac" in parsed) {
    const expected = await computeMac(host.secret, host.id, parsed.step);
    if (!constantTimeEqual(expected, parsed.mac))
      return { ok: false, error: "invalid_code" };
    const window = checkWindow(parsed.step, nowMs, input.scannedAtMs);
    if (!window.ok) return { ok: false, error: window.reason };
    const { verification, scannedAtMs } = window;
    return { ok: true, host, step: parsed.step, verification, scannedAtMs };
  }

  // Typed codes are always live: try every step in the online window.
  if (!("digits" in parsed)) return { ok: false, error: "invalid_code" };
  let matched: number | null = null;
  for (const s of candidateSteps(nowMs)) {
    const digits = await computeDigits(host.secret, host.id, s);
    if (constantTimeEqual(digits, parsed.digits)) matched = s;
  }
  if (matched === null) return { ok: false, error: "invalid_code" };
  return {
    ok: true,
    host,
    step: matched,
    verification: "online",
    scannedAtMs: nowMs,
  };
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
