import { describe, expect, it } from "vitest";
import { base64urlToBytes, bytesToBase64url } from "./base64url";
import {
  buildPayload,
  checkWindow,
  computeDigits,
  computeMac,
  constantTimeEqual,
  extractPayload,
  formatShortId,
  msLeftInStep,
  parseManualCode,
  parsePayload,
  stepAt,
} from "./stamp-code";

const SECRET = bytesToBase64url(new Uint8Array(32).map((_, i) => i + 1));
const HOST_ID = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";
const SHORT_ID = "abcde23456";
const NOW = Date.UTC(2026, 11, 15, 10, 0, 7); // 15 Dec 2026, 14:00:07 Dubai

describe("base64url", () => {
  it("round-trips bytes without padding", () => {
    const bytes = new Uint8Array([0, 255, 62, 63, 128, 1]);
    const encoded = bytesToBase64url(bytes);
    expect(encoded).not.toMatch(/[+/=]/);
    expect(Array.from(base64urlToBytes(encoded))).toEqual(Array.from(bytes));
  });
  it("rejects invalid characters", () => {
    expect(() => base64urlToBytes("ab+c")).toThrow();
  });
});

describe("code generation", () => {
  it("is deterministic and 22 chars long", async () => {
    const a = await computeMac(SECRET, HOST_ID, 1000);
    const b = await computeMac(SECRET, HOST_ID, 1000);
    expect(a).toBe(b);
    expect(a).toHaveLength(22);
  });

  it("changes every step and per host", async () => {
    const a = await computeMac(SECRET, HOST_ID, 1000);
    expect(await computeMac(SECRET, HOST_ID, 1001)).not.toBe(a);
    expect(
      await computeMac(SECRET, HOST_ID.replace("3f", "4f"), 1000),
    ).not.toBe(a);
  });

  it("matches an independent Node HMAC implementation", async () => {
    const { createHmac } = await import("node:crypto");
    const expected = createHmac("sha256", Buffer.from(base64urlToBytes(SECRET)))
      .update(`DP1|${HOST_ID}|1000`)
      .digest("base64url")
      .slice(0, 22);
    expect(await computeMac(SECRET, HOST_ID, 1000)).toBe(expected);
  });

  it("builds and parses a payload", async () => {
    const payload = await buildPayload(SECRET, HOST_ID, SHORT_ID, stepAt(NOW));
    expect(payload).toMatch(/^DP1\.abcde23456\.\d+\.[A-Za-z0-9_-]{22}$/);
    expect(parsePayload(payload)).toEqual({
      shortId: SHORT_ID,
      step: stepAt(NOW),
      mac: payload.split(".")[3],
    });
  });

  it("produces a 6-digit manual code", async () => {
    const digits = await computeDigits(SECRET, HOST_ID, 1000);
    expect(digits).toMatch(/^\d{6}$/);
    expect(await computeDigits(SECRET, HOST_ID, 1000)).toBe(digits);
  });

  it("knows how long is left in a step", () => {
    expect(msLeftInStep(NOW)).toBe(23_000);
  });
});

describe("parsing", () => {
  it.each([
    "",
    "DP1.abcde23456.123",
    "DP2.abcde23456.123.AAAAAAAAAAAAAAAAAAAAAA",
    "DP1.ABCDE23456.123.AAAAAAAAAAAAAAAAAAAAAA", // upper-case short id
    "DP1.abcde2345l.123.AAAAAAAAAAAAAAAAAAAAAA", // look-alike letter
    "DP1.abcde23456.-5.AAAAAAAAAAAAAAAAAAAAAA",
    "DP1.abcde23456.123.AAAAAAAAAAAAAAAAAAAAA", // 21-char mac
    "DP1.abcde23456.123.AAAAAAAAAAAAAAAAAAAAAA.extra",
  ])("rejects malformed payload %j", (value) => {
    expect(parsePayload(value)).toBeNull();
  });

  it("extracts the payload from a stamp URL or raw text", () => {
    const payload = "DP1.abcde23456.123.AAAAAAAAAAAAAAAAAAAAAA";
    expect(extractPayload(`https://dhafra.example/s/${payload}`)).toBe(payload);
    expect(extractPayload(`https://dhafra.example/ar/s/${payload}`)).toBe(
      payload,
    );
    expect(extractPayload(payload)).toBe(payload);
    expect(extractPayload("https://example.com/something")).toBeNull();
    expect(extractPayload("hello")).toBeNull();
  });

  it("parses a manual code with spaces and capitals", () => {
    expect(parseManualCode(" ABCDE 23456  123456 ")).toEqual({
      shortId: SHORT_ID,
      digits: "123456",
    });
    expect(parseManualCode("abcde-23456-12345")).toBeNull();
  });

  it("formats the short id for display", () => {
    expect(formatShortId(SHORT_ID)).toBe("abcde 23456");
  });

  it("compares in constant time", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});

describe("time window (online)", () => {
  const nowStep = stepAt(NOW);

  it("accepts the current step", () => {
    expect(checkWindow(nowStep, NOW, NOW)).toMatchObject({
      ok: true,
      verification: "online",
    });
  });
  it("accepts up to 2 steps behind and 1 ahead", () => {
    expect(checkWindow(nowStep - 2, NOW, NOW).ok).toBe(true);
    expect(checkWindow(nowStep + 1, NOW, NOW).ok).toBe(true);
  });
  it("rejects a screenshot taken 2 minutes earlier", () => {
    const screenshotStep = stepAt(NOW - 120_000);
    expect(checkWindow(screenshotStep, NOW, NOW)).toEqual({
      ok: false,
      reason: "expired",
    });
  });
  it("rejects a code from the future", () => {
    expect(checkWindow(nowStep + 2, NOW, NOW)).toEqual({
      ok: false,
      reason: "not_yet_valid",
    });
  });
  it("rejects a scan time in the future", () => {
    expect(checkWindow(nowStep, NOW, NOW + 60_000)).toEqual({
      ok: false,
      reason: "future_scan",
    });
  });
  it("tolerates a few seconds of clock skew", () => {
    expect(checkWindow(nowStep, NOW, NOW + 3_000).ok).toBe(true);
  });
  it("treats a missing scan time as now", () => {
    expect(checkWindow(nowStep, NOW).ok).toBe(true);
  });
});

describe("time window (offline, late sync)", () => {
  it("accepts a scan from 3 hours ago when the step matches the scan time", () => {
    const scannedAt = NOW - 3 * 3600_000;
    expect(checkWindow(stepAt(scannedAt), NOW, scannedAt)).toMatchObject({
      ok: true,
      verification: "offline",
    });
  });
  it("accepts ±1 step around the scan time", () => {
    const scannedAt = NOW - 3600_000;
    expect(checkWindow(stepAt(scannedAt) + 1, NOW, scannedAt).ok).toBe(true);
    expect(checkWindow(stepAt(scannedAt) - 1, NOW, scannedAt).ok).toBe(true);
  });
  it("rejects a step that doesn't match the scan time", () => {
    const scannedAt = NOW - 3600_000;
    expect(checkWindow(stepAt(scannedAt) - 3, NOW, scannedAt)).toEqual({
      ok: false,
      reason: "expired",
    });
  });
  it("rejects scans older than 24 hours", () => {
    const scannedAt = NOW - 25 * 3600_000;
    expect(checkWindow(stepAt(scannedAt), NOW, scannedAt)).toEqual({
      ok: false,
      reason: "too_old",
    });
  });
});
