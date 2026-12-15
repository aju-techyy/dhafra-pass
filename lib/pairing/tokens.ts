import "server-only";

import { createHash, randomBytes } from "node:crypto";

export const PAIRING_TTL_MS = 15 * 60 * 1000;
export const PAIRING_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/** 32 random bytes, base64url (43 chars). Only its hash is stored. */
export function newPairingToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashPairingToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
