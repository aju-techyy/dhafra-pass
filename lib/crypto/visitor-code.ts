import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Visitor code (BUILD_SPEC §3.4): DPV1.<visitorId>.<sig>, signed with a server
 * secret, so nobody can make up a code for another passport. Server only.
 */
const CODE_RE =
  /^DPV1\.([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/;

function sign(secret: string, visitorId: string): string {
  return createHmac("sha256", secret)
    .update(`DPV1|${visitorId}`)
    .digest("base64url");
}

export function buildVisitorCode(secret: string, visitorId: string): string {
  const id = visitorId.toLowerCase();
  return `DPV1.${id}.${sign(secret, id)}`;
}

/** The visitor's id, or null if the code is malformed or wasn't signed by us. */
export function verifyVisitorCode(secret: string, code: string): string | null {
  const m = CODE_RE.exec(code.trim());
  if (!m) return null;
  const expected = Buffer.from(sign(secret, m[1]));
  const given = Buffer.from(m[2]);
  return expected.length === given.length && timingSafeEqual(expected, given)
    ? m[1]
    : null;
}

export function visitorCodeSecret(): string {
  const secret = process.env.VISITOR_CODE_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "Missing environment variable VISITOR_CODE_SECRET (32+ characters, server only).",
    );
  }
  return secret;
}
