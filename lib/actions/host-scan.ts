"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireManagedHost, type HostAccess } from "@/lib/auth/require-host";
import {
  verifyVisitorCode,
  visitorCodeSecret,
} from "@/lib/crypto/visitor-code";
import type { Bilingual } from "@/lib/data/types";
import { takeAttempt } from "@/lib/limits";
import { rewardProgress, type RewardProgress } from "@/lib/rewards/progress";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * "Scan visitor" (BUILD_SPEC §3.4). The visitor is always taken from their signed
 * code, never from an id the browser sends, and it is checked again on confirm.
 */

export type ScanError =
  | "invalid_code"
  | "unknown_visitor"
  | "not_visitor"
  | "not_approved"
  | "rate_limited"
  | "not_ready"
  | "failed";

type Failure = { ok: false; error: ScanError };
type Visitor = { id: string; name: string | null };

const fail = (error: ScanError): Failure => ({ ok: false, error });

const WINDOW_S = 10 * 60;
const code = z.string().trim().min(1).max(200);

async function findVisitor(
  admin: SupabaseClient,
  { viewer, host }: HostAccess,
  scanned: string,
): Promise<{ ok: true; visitor: Visitor } | Failure> {
  const id = verifyVisitorCode(visitorCodeSecret(), scanned);
  if (!id) return fail("invalid_code");
  const [profile, manages] = await Promise.all([
    admin
      .from("profiles")
      .select("role, display_name")
      .eq("id", id)
      .maybeSingle(),
    admin
      .from("host_managers")
      .select("host_id", { count: "exact", head: true })
      .eq("host_id", host.id)
      .eq("user_id", id),
  ]);
  const error = profile.error ?? manages.error;
  if (error) throw new Error(`findVisitor: ${error.message}`);
  if (!profile.data) return fail("unknown_visitor");
  // No rewards for the host's own account, or for any host's phone.
  if (
    id === viewer.userId ||
    profile.data.role === "host" ||
    (manages.count ?? 0) > 0
  )
    return fail("not_visitor");
  return { ok: true, visitor: { id, name: profile.data.display_name ?? null } };
}

async function countStamps(
  admin: SupabaseClient,
  hostId: string,
  visitorId: string,
): Promise<number> {
  // One stamp per host per day, so this is the number of different days.
  const { count, error } = await admin
    .from("stamps")
    .select("id", { count: "exact", head: true })
    .eq("host_id", hostId)
    .eq("visitor_id", visitorId);
  if (error) throw new Error(`countStamps: ${error.message}`);
  return count ?? 0;
}

export type ScannedVisitor = {
  name: string | null;
  rewards: ({ id: string; title: Bilingual } & RewardProgress)[];
};

/** Who this is, and which rewards they have earned here. */
export async function lookupVisitor(
  input: unknown,
): Promise<{ ok: true; visitor: ScannedVisitor } | Failure> {
  const access = await requireManagedHost(input);
  const { host, viewer } = access;
  const parsed = z.object({ code }).safeParse(input);
  if (!parsed.success) return fail("invalid_code");
  if (!host.approved) return fail("not_approved");

  try {
    const admin = createAdminClient();
    if (!(await takeAttempt(admin, `scan:${viewer.userId}`, 60, WINDOW_S)))
      return fail("rate_limited");
    const found = await findVisitor(admin, access, parsed.data.code);
    if (!found.ok) return found;
    const { visitor } = found;

    const [rewards, stampDays, redemptions] = await Promise.all([
      admin
        .from("rewards")
        .select("id, title_en, title_ar, stamps_required")
        .eq("host_id", host.id)
        .eq("active", true)
        .order("stamps_required"),
      countStamps(admin, host.id, visitor.id),
      admin
        .from("redemptions")
        .select("reward_id")
        .eq("visitor_id", visitor.id),
    ]);
    const error = rewards.error ?? redemptions.error;
    if (error) throw new Error(error.message);
    const used = redemptions.data ?? [];
    return {
      ok: true,
      visitor: {
        name: visitor.name,
        rewards: (rewards.data ?? []).map((r) => ({
          id: r.id,
          title: { en: r.title_en, ar: r.title_ar },
          ...rewardProgress(
            r.stamps_required,
            stampDays,
            used.filter((x) => x.reward_id === r.id).length,
          ),
        })),
      },
    };
  } catch (e) {
    console.error("lookupVisitor", e);
    return fail("failed");
  }
}

const redeemSchema = z.object({
  code,
  rewardId: z.uuid(),
  requestId: z.uuid(),
});

/** The host hands over a reward. Safe to send twice with the same requestId. */
export async function redeemReward(
  input: unknown,
): Promise<{ ok: true } | Failure> {
  const access = await requireManagedHost(input);
  const { host, viewer } = access;
  const parsed = redeemSchema.safeParse(input);
  if (!parsed.success) return fail("failed");
  const { rewardId, requestId } = parsed.data;
  if (!host.approved) return fail("not_approved");

  try {
    const admin = createAdminClient();
    if (!(await takeAttempt(admin, `confirm:${viewer.userId}`, 30, WINDOW_S)))
      return fail("rate_limited");
    const found = await findVisitor(admin, access, parsed.data.code);
    if (!found.ok) return found;
    const visitorId = found.visitor.id;

    const [reward, stampDays, redemptions] = await Promise.all([
      admin
        .from("rewards")
        .select("stamps_required")
        .eq("id", rewardId)
        .eq("host_id", host.id)
        .eq("active", true)
        .maybeSingle(),
      countStamps(admin, host.id, visitorId),
      admin
        .from("redemptions")
        .select("request_id")
        .eq("reward_id", rewardId)
        .eq("visitor_id", visitorId),
    ]);
    const error = reward.error ?? redemptions.error;
    if (error) throw new Error(error.message);
    if (!reward.data) return fail("not_ready");
    const used = redemptions.data ?? [];
    if (used.some((r) => r.request_id === requestId)) return { ok: true };
    const { ready } = rewardProgress(
      reward.data.stamps_required,
      stampDays,
      used.length,
    );
    if (!ready) return fail("not_ready");

    const { error: insertError } = await admin.from("redemptions").insert({
      reward_id: rewardId,
      visitor_id: visitorId,
      round: used.length + 1,
      confirmed_by: viewer.userId,
      request_id: requestId,
    });
    // Same round already taken: another phone redeemed it a moment ago.
    if (insertError?.code === "23505") return fail("not_ready");
    if (insertError) throw new Error(insertError.message);
    return { ok: true };
  } catch (e) {
    console.error("redeemReward", e);
    return fail("failed");
  }
}
