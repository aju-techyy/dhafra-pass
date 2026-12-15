/**
 * Proof-of-presence stamp code (BUILD_SPEC §3). ONE implementation shared by
 * the host device (browser, Web Crypto) and the server (Node 24, Web Crypto).
 *
 *   payload = DP1.<shortId>.<step>.<mac>
 *   step    = floor(unix_seconds / 30)
 *   mac     = base64url(HMAC-SHA256(key, "DP1|" + hostId + "|" + step))[0..22]
 *   key     = base64url-decoded host secret (32 bytes)
 *
 * Manual fallback (typed by the visitor): <shortId> + 6 digits, where the
 * digits are an HOTP-style truncation of the same HMAC.
 */
import { base64urlToBytes, bytesToBase64url } from "./base64url";

export const STEP_SECONDS = 30;
export const MAC_LENGTH = 22;
export const PAYLOAD_PREFIX = "DP1";

/** Accepted step window for live claims: [now − 2, now + 1]. */
export const ONLINE_STEPS_BEHIND = 2;
export const ONLINE_STEPS_AHEAD = 1;
/** A claim whose scan happened more than this long ago is an offline (late-synced) claim. */
export const OFFLINE_THRESHOLD_MS = 60_000;
/** Late sync allowed for up to 24 h after the scan. */
export const OFFLINE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Allowed tolerance between the scan's step and the code's step for offline claims. */
export const OFFLINE_STEP_TOLERANCE = 1;
/** Small allowance for phone clocks running slightly ahead of the server. */
export const FUTURE_SKEW_MS = 5_000;

const SHORT_ID_RE = /^[a-km-np-z2-9]{10}$/;
const PAYLOAD_RE =
  /^DP1\.([a-km-np-z2-9]{10})\.(\d{1,12})\.([A-Za-z0-9_-]{22})$/;
const MANUAL_RE = /^([a-km-np-z2-9]{10})(\d{6})$/;

export type ParsedPayload = { shortId: string; step: number; mac: string };
export type ParsedManualCode = { shortId: string; digits: string };

export function stepAt(ms: number): number {
  return Math.floor(ms / 1000 / STEP_SECONDS);
}

/** Milliseconds until the current step ends. */
export function msLeftInStep(ms: number): number {
  return STEP_SECONDS * 1000 - (ms % (STEP_SECONDS * 1000));
}

async function hmac(
  secret: string,
  hostId: string,
  step: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    base64urlToBytes(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const message = new TextEncoder().encode(
    `${PAYLOAD_PREFIX}|${hostId.toLowerCase()}|${step}`,
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, message));
}

export async function computeMac(
  secret: string,
  hostId: string,
  step: number,
): Promise<string> {
  return bytesToBase64url(await hmac(secret, hostId, step)).slice(
    0,
    MAC_LENGTH,
  );
}

/** 6-digit code for manual entry (RFC 4226 dynamic truncation of the same HMAC). */
export async function computeDigits(
  secret: string,
  hostId: string,
  step: number,
): Promise<string> {
  const h = await hmac(secret, hostId, step);
  const offset = h[h.length - 1] & 0x0f;
  const bin =
    ((h[offset] & 0x7f) << 24) |
    (h[offset + 1] << 16) |
    (h[offset + 2] << 8) |
    h[offset + 3];
  return String(bin % 1_000_000).padStart(6, "0");
}

export async function buildPayload(
  secret: string,
  hostId: string,
  shortId: string,
  step: number,
): Promise<string> {
  return `${PAYLOAD_PREFIX}.${shortId}.${step}.${await computeMac(secret, hostId, step)}`;
}

/** Accepts a raw payload or any URL whose last path segment is the payload. */
export function extractPayload(scanned: string): string | null {
  const value = scanned.trim();
  if (value.length > 500) return null;
  if (value.startsWith(`${PAYLOAD_PREFIX}.`)) return value;
  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean);
    const sIndex = parts.lastIndexOf("s");
    if (sIndex >= 0 && parts[sIndex + 1])
      return decodeURIComponent(parts[sIndex + 1]);
  } catch {
    // not a URL
  }
  return null;
}

export function parsePayload(payload: string): ParsedPayload | null {
  const m = PAYLOAD_RE.exec(payload);
  if (!m) return null;
  const step = Number(m[2]);
  if (!Number.isSafeInteger(step)) return null;
  return { shortId: m[1], step, mac: m[3] };
}

/** Manual entry: ignores spaces, dots and dashes; case-insensitive. */
export function parseManualCode(input: string): ParsedManualCode | null {
  const cleaned = input.toLowerCase().replace(/[\s.\-·]/g, "");
  const m = MANUAL_RE.exec(cleaned);
  return m ? { shortId: m[1], digits: m[2] } : null;
}

export function isShortId(value: string): boolean {
  return SHORT_ID_RE.test(value);
}

/** "abcdefghij" → "abcde fghij" for display under the QR. */
export function formatShortId(shortId: string): string {
  return `${shortId.slice(0, 5)} ${shortId.slice(5)}`;
}

/** Constant-time string comparison (same length required, no early exit). */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export type WindowResult =
  | { ok: true; verification: "online" | "offline"; scannedAtMs: number }
  | {
      ok: false;
      reason: "expired" | "not_yet_valid" | "future_scan" | "too_old";
    };

/**
 * Time-window rules (BUILD_SPEC §3.3, steps 3–4).
 * - Online (scan within the last 60 s): step ∈ [nowStep − 2, nowStep + 1].
 * - Offline (scan older than 60 s, late-synced): |step − step(scannedAt)| ≤ 1,
 *   scan within the last 24 h and not in the future.
 */
export function checkWindow(
  step: number,
  nowMs: number,
  scannedAtMs?: number,
): WindowResult {
  const scannedAt = scannedAtMs ?? nowMs;
  if (scannedAt > nowMs + FUTURE_SKEW_MS)
    return { ok: false, reason: "future_scan" };

  const effectiveScan = Math.min(scannedAt, nowMs);
  const age = nowMs - effectiveScan;

  if (age <= OFFLINE_THRESHOLD_MS) {
    const nowStep = stepAt(nowMs);
    if (step < nowStep - ONLINE_STEPS_BEHIND)
      return { ok: false, reason: "expired" };
    if (step > nowStep + ONLINE_STEPS_AHEAD)
      return { ok: false, reason: "not_yet_valid" };
    return { ok: true, verification: "online", scannedAtMs: effectiveScan };
  }

  if (age > OFFLINE_MAX_AGE_MS) return { ok: false, reason: "too_old" };
  const scanStep = stepAt(effectiveScan);
  if (Math.abs(step - scanStep) > OFFLINE_STEP_TOLERANCE)
    return { ok: false, reason: "expired" };
  return { ok: true, verification: "offline", scannedAtMs: effectiveScan };
}

/** Steps a manual code may belong to (online only): [now − 2, now + 1]. */
export function candidateSteps(nowMs: number): number[] {
  const now = stepAt(nowMs);
  const steps: number[] = [];
  for (let s = now - ONLINE_STEPS_BEHIND; s <= now + ONLINE_STEPS_AHEAD; s++)
    steps.push(s);
  return steps;
}
