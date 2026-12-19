import { describe, expect, it } from "vitest";
import { readClaimResponse } from "./claim-outcome";

const NOW = 1_800_000_000_000;

describe("readClaimResponse", () => {
  it("reads a stamp and fills in missing progress", () => {
    const outcome = readClaimResponse(
      200,
      { ok: true, stamp: { id: "s" }, isFirst: true },
      NOW,
      NOW,
    );
    expect(outcome).toMatchObject({
      kind: "done",
      done: {
        isFirst: true,
        duplicate: false,
        newlyEarned: { collections: [], achievements: [], level: null },
        story: null,
      },
    });
  });

  it("reads which story the stamp leads to", () => {
    const story = { id: "s1", hasAudio: true };
    expect(
      readClaimResponse(200, { ok: true, stamp: { id: "s" }, story }, NOW, NOW),
    ).toMatchObject({ kind: "done", done: { story } });
  });

  it("keeps the scan when the problem is ours or temporary", () => {
    expect(readClaimResponse(500, null, NOW, NOW).kind).toBe("retry");
    expect(
      readClaimResponse(429, { ok: false, error: "rate_limited" }, NOW, NOW),
    ).toEqual({ kind: "retry", error: "rate_limited" });
    expect(
      readClaimResponse(401, { ok: false, error: "no_session" }, NOW, NOW).kind,
    ).toBe("retry");
  });

  it("gives up on codes that can never work", () => {
    for (const error of ["invalid_code", "too_old", "offline_limit"]) {
      expect(readClaimResponse(422, { ok: false, error }, NOW, NOW)).toEqual({
        kind: "error",
        error,
      });
    }
    expect(
      readClaimResponse(400, { ok: false, error: "<script>" }, NOW, NOW),
    ).toEqual({ kind: "error", error: "unknown" });
  });

  it("retries an 'expired' answer only in the gap before the offline rule", () => {
    const expired = { ok: false, error: "expired" };
    const at = (age: number) =>
      readClaimResponse(422, expired, NOW - age, NOW).kind;
    expect(at(1_000)).toBe("error"); // an old screenshot, scanned just now
    expect(at(50_000)).toBe("retry");
    expect(at(120_000)).toBe("error");
  });
});
