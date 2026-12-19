import { beforeEach, describe, expect, it, vi } from "vitest";
import { bytesToBase64url } from "@/lib/crypto/base64url";
import { buildPayload, computeDigits, stepAt } from "@/lib/crypto/stamp-code";
import { dubaiDay } from "@/lib/time/dubai";
import {
  claimStamp,
  OFFLINE_DAILY_LIMIT,
  RATE_LIMIT_MAX,
  type ClaimHost,
  type ClaimRepo,
  type StoredStamp,
} from "./claim-service";

const NOW = Date.UTC(2026, 11, 15, 10, 0, 7);
const VISITOR = "11111111-1111-4111-8111-111111111111";
const SECRET = bytesToBase64url(new Uint8Array(32).fill(7));

function makeHost(overrides: Partial<ClaimHost> = {}): ClaimHost {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    shortId: "abcde23456",
    slug: "umm-saeed",
    status: "approved",
    townId: "town-liwa",
    secret: SECRET,
    ...overrides,
  };
}

class FakeRepo implements ClaimRepo {
  hosts: ClaimHost[] = [makeHost()];
  attempts: number[] = [];
  managers = new Set<string>();
  stamps: (StoredStamp & { visitorId: string })[] = [];
  eventForTown: Record<string, string> = { "town-liwa": "event-liwa" };

  async countRecentAttempts(_v: string, sinceMs: number) {
    return this.attempts.filter((t) => t >= sinceMs).length;
  }
  async recordAttempt() {
    this.attempts.push(NOW);
  }
  async findHostByShortId(shortId: string) {
    return this.hosts.find((h) => h.shortId === shortId) ?? null;
  }
  async isManager(visitorId: string, hostId: string) {
    return this.managers.has(`${visitorId}:${hostId}`);
  }
  async countOfflineStampsOnDay(visitorId: string, day: string) {
    return this.stamps.filter(
      (s) =>
        s.visitorId === visitorId &&
        s.stampDay === day &&
        s.verification === "offline",
    ).length;
  }
  async findStamp(visitorId: string, hostId: string, day: string) {
    return (
      this.stamps.find(
        (s) =>
          s.visitorId === visitorId &&
          s.hostId === hostId &&
          s.stampDay === day,
      ) ?? null
    );
  }
  async findEventId(_at: number, townId: string) {
    return this.eventForTown[townId] ?? null;
  }
  async insertStamp(input: Parameters<ClaimRepo["insertStamp"]>[0]) {
    const day = dubaiDay(input.scannedAtMs);
    if (await this.findStamp(input.visitorId, input.hostId, day)) return null;
    const stamp = {
      id: `stamp-${this.stamps.length + 1}`,
      visitorId: input.visitorId,
      hostId: input.hostId,
      stampDay: day,
      eventId: input.eventId,
      verification: input.verification,
    };
    this.stamps.push(stamp);
    return stamp;
  }
  progress: () => ReturnType<ClaimRepo["recordProgress"]> = async () => ({
    collections: [],
    achievements: [],
  });
  recordProgress() {
    return this.progress();
  }
  async visitorStats(visitorId: string) {
    const mine = this.stamps.filter((s) => s.visitorId === visitorId);
    return {
      distinctHosts: new Set(mine.map((s) => s.hostId)).size,
      eventsAttended: new Set(mine.map((s) => s.eventId).filter(Boolean)).size,
    };
  }
}

let repo: FakeRepo;
beforeEach(() => {
  repo = new FakeRepo();
});

async function livePayload(atMs = NOW, host = makeHost()) {
  return buildPayload(host.secret, host.id, host.shortId, stepAt(atMs));
}

describe("claimStamp", () => {
  it("accepts a valid live code, attaches the event and earns the first level", async () => {
    const result = await claimStamp(
      repo,
      VISITOR,
      { kind: "payload", payload: await livePayload(), scannedAtMs: NOW },
      NOW,
    );
    expect(result).toMatchObject({
      ok: true,
      duplicate: false,
      hostSlug: "umm-saeed",
      stamp: {
        verification: "online",
        eventId: "event-liwa",
        stampDay: "2026-12-15",
      },
      newlyEarned: { level: "guest", collections: [], achievements: [] },
    });
  });

  it("returns newly earned achievements with the stamp", async () => {
    const earned = {
      slug: "first-stamp",
      name: { en: "First stamp", ar: "الختم الأول" },
      description: { en: "", ar: "" },
      icon: "stamp",
    };
    repo.progress = async () => ({ collections: [], achievements: [earned] });
    const result = await claimStamp(
      repo,
      VISITOR,
      { kind: "payload", payload: await livePayload() },
      NOW,
    );
    expect(result).toMatchObject({
      ok: true,
      newlyEarned: { level: "guest", achievements: [earned] },
    });
  });

  it("still gives the stamp when the progress engine fails", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    repo.progress = async () => {
      throw new Error("no such table");
    };
    const result = await claimStamp(
      repo,
      VISITOR,
      { kind: "payload", payload: await livePayload() },
      NOW,
    );
    expect(result).toMatchObject({
      ok: true,
      duplicate: false,
      newlyEarned: { collections: [], achievements: [], level: "guest" },
    });
    expect(repo.stamps).toHaveLength(1);
  });

  it("returns the same stamp for a second claim the same day (idempotent)", async () => {
    const first = await claimStamp(
      repo,
      VISITOR,
      { kind: "payload", payload: await livePayload() },
      NOW,
    );
    const later = NOW + 3600_000;
    const second = await claimStamp(
      repo,
      VISITOR,
      { kind: "payload", payload: await livePayload(later) },
      later,
    );
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(second.duplicate).toBe(true);
      expect(second.stamp.id).toBe(first.stamp.id);
      expect(second.newlyEarned.level).toBeNull();
    }
    expect(repo.stamps).toHaveLength(1);
  });

  it("rejects a tampered code", async () => {
    const payload = await livePayload();
    const tampered = payload.slice(0, -1) + (payload.endsWith("A") ? "B" : "A");
    expect(
      await claimStamp(
        repo,
        VISITOR,
        { kind: "payload", payload: tampered },
        NOW,
      ),
    ).toEqual({
      ok: false,
      error: "invalid_code",
    });
  });

  it("rejects a code signed with another host's secret", async () => {
    const forged = await buildPayload(
      bytesToBase64url(new Uint8Array(32).fill(9)),
      makeHost().id,
      "abcde23456",
      stepAt(NOW),
    );
    expect(
      await claimStamp(
        repo,
        VISITOR,
        { kind: "payload", payload: forged },
        NOW,
      ),
    ).toMatchObject({
      ok: false,
      error: "invalid_code",
    });
  });

  it("rejects a screenshot taken 2 minutes earlier", async () => {
    const old = await livePayload(NOW - 120_000);
    expect(
      await claimStamp(
        repo,
        VISITOR,
        { kind: "payload", payload: old, scannedAtMs: NOW },
        NOW,
      ),
    ).toEqual({ ok: false, error: "expired" });
  });

  it("rejects unknown and unapproved hosts", async () => {
    repo.hosts = [makeHost({ status: "suspended" })];
    expect(
      await claimStamp(
        repo,
        VISITOR,
        { kind: "payload", payload: await livePayload() },
        NOW,
      ),
    ).toEqual({
      ok: false,
      error: "unknown_host",
    });
    repo.hosts = [];
    expect(
      await claimStamp(
        repo,
        VISITOR,
        { kind: "payload", payload: await livePayload() },
        NOW,
      ),
    ).toEqual({
      ok: false,
      error: "unknown_host",
    });
  });

  it("stops hosts stamping their own passport", async () => {
    repo.managers.add(`${VISITOR}:${makeHost().id}`);
    expect(
      await claimStamp(
        repo,
        VISITOR,
        { kind: "payload", payload: await livePayload() },
        NOW,
      ),
    ).toEqual({
      ok: false,
      error: "own_stamp",
    });
  });

  it("rate-limits after 20 attempts in 10 minutes", async () => {
    repo.attempts = Array.from({ length: RATE_LIMIT_MAX }, () => NOW - 1000);
    expect(
      await claimStamp(
        repo,
        VISITOR,
        { kind: "payload", payload: await livePayload() },
        NOW,
      ),
    ).toEqual({
      ok: false,
      error: "rate_limited",
    });
  });

  it("accepts a late-synced offline scan and files it under the scan day", async () => {
    const scannedAt = NOW - 20 * 3600_000; // yesterday evening in Dubai
    const result = await claimStamp(
      repo,
      VISITOR,
      {
        kind: "payload",
        payload: await livePayload(scannedAt),
        scannedAtMs: scannedAt,
      },
      NOW,
    );
    expect(result).toMatchObject({
      ok: true,
      stamp: { verification: "offline", stampDay: dubaiDay(scannedAt) },
    });
  });

  it(`caps offline claims at ${OFFLINE_DAILY_LIMIT} per day`, async () => {
    const scannedAt = NOW - 2 * 3600_000;
    for (let i = 0; i < OFFLINE_DAILY_LIMIT; i++) {
      repo.stamps.push({
        id: `x${i}`,
        visitorId: VISITOR,
        hostId: `other-${i}`,
        stampDay: dubaiDay(scannedAt),
        eventId: null,
        verification: "offline",
      });
    }
    expect(
      await claimStamp(
        repo,
        VISITOR,
        {
          kind: "payload",
          payload: await livePayload(scannedAt),
          scannedAtMs: scannedAt,
        },
        NOW,
      ),
    ).toEqual({ ok: false, error: "offline_limit" });
  });

  it("accepts a typed manual code within the live window", async () => {
    const host = makeHost();
    const digits = await computeDigits(
      host.secret,
      host.id,
      stepAt(NOW - 30_000),
    );
    const result = await claimStamp(
      repo,
      VISITOR,
      { kind: "manual", code: `abcde 23456 ${digits}` },
      NOW,
    );
    expect(result).toMatchObject({
      ok: true,
      stamp: { verification: "online" },
    });
  });

  it("rejects a wrong or stale manual code", async () => {
    const host = makeHost();
    const stale = await computeDigits(
      host.secret,
      host.id,
      stepAt(NOW - 300_000),
    );
    expect(
      await claimStamp(
        repo,
        VISITOR,
        { kind: "manual", code: `abcde23456${stale}` },
        NOW,
      ),
    ).toEqual({
      ok: false,
      error: "invalid_code",
    });
  });

  it("rejects malformed input before touching the rate limit", async () => {
    expect(
      await claimStamp(
        repo,
        VISITOR,
        { kind: "payload", payload: "nonsense" },
        NOW,
      ),
    ).toEqual({
      ok: false,
      error: "invalid_code",
    });
    expect(repo.attempts).toHaveLength(0);
  });
});
