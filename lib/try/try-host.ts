import "server-only";

import {
  buildPayload,
  computeDigits,
  msLeftInStep,
  stepAt,
} from "@/lib/crypto/stamp-code";
import { HOST_SUMMARY_SELECT, mapHostSummary, one } from "@/lib/data/mappers";
import type { HostSummary } from "@/lib/data/types";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The ONE host whose live code is public, on /try. It must be a sample: real
 * hosts show their code on their own phone only, which is what proves a visitor
 * was there. The address is fixed here and nothing from the request is used, so
 * no one can ask for another host's code.
 */
export const TRY_HOST_SLUG = "umm-saeed";

async function loadTryHost() {
  const { data, error } = await createAdminClient()
    .from("hosts")
    .select(`${HOST_SUMMARY_SELECT}, short_id, status, host_secrets(secret)`)
    .eq("slug", TRY_HOST_SLUG)
    .eq("is_sample", true)
    .eq("status", "approved")
    .maybeSingle();
  if (error) throw new Error(`loadTryHost: ${error.message}`);
  const host = mapHostSummary(data);
  const secret = one(data?.host_secrets)?.secret;
  // Checked again on the row itself, so a changed query can't open this up.
  if (
    !data ||
    !host?.isSample ||
    host.slug !== TRY_HOST_SLUG ||
    data.status !== "approved" ||
    typeof secret !== "string"
  )
    return null;
  return { host, shortId: String(data.short_id), secret };
}

/** Who /try introduces, or null when that host isn't available. */
export async function getTryHost(): Promise<HostSummary | null> {
  return (await loadTryHost())?.host ?? null;
}

export type TryCode = {
  payload: string;
  shortId: string;
  digits: string;
  /** How long until the next code. */
  msLeft: number;
};

/** The live code right now. The secret stays on the server. */
export async function getTryCode(now: number): Promise<TryCode | null> {
  const found = await loadTryHost();
  if (!found) return null;
  const { host, shortId, secret } = found;
  const step = stepAt(now);
  const [payload, digits] = await Promise.all([
    buildPayload(secret, host.id, shortId, step),
    computeDigits(secret, host.id, step),
  ]);
  return { payload, shortId, digits, msLeft: msLeftInStep(now) };
}
