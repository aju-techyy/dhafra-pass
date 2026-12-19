import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { refreshProgress } from "@/lib/data/progress";

/**
 * A visitor collected stamps on a second phone, then opened their kept passport
 * there: move those stamps, used rewards, follows, messages and heard stories into
 * the kept one, and remove the temporary passport.
 *
 * Both ids must come from verified sessions of the same browser, and `from` must
 * be an anonymous passport. Nothing is deleted unless everything was moved.
 */
export async function joinPassports(
  admin: SupabaseClient,
  from: string,
  into: string,
): Promise<void> {
  const [mine, theirs] = await Promise.all([
    admin
      .from("stamps")
      .select("id, host_id, stamp_day")
      .eq("visitor_id", from),
    admin.from("stamps").select("host_id, stamp_day").eq("visitor_id", into),
  ]);
  if (mine.error || theirs.error)
    throw new Error(
      `joinPassports: ${(mine.error ?? theirs.error)?.message ?? "read"}`,
    );

  // One stamp per host per day: skip the ones the kept passport already has.
  const has = new Set(
    (theirs.data ?? []).map((s) => `${s.host_id}|${s.stamp_day}`),
  );
  const move = (mine.data ?? [])
    .filter((s) => !has.has(`${s.host_id}|${s.stamp_day}`))
    .map((s) => s.id as string);
  if (move.length > 0) {
    const { error } = await admin
      .from("stamps")
      .update({ visitor_id: into })
      .in("id", move)
      .eq("visitor_id", from);
    if (error) throw new Error(`joinPassports: ${error.message}`);
  }

  await moveRedemptions(admin, from, into);
  await moveNetwork(admin, from, into);
  await moveListens(admin, from, into);
  await refreshProgress(into);

  const { data: names } = await admin
    .from("profiles")
    .select("id, display_name, interests")
    .in("id", [from, into]);
  const old = names?.find((p) => p.id === from);
  const kept = names?.find((p) => p.id === into);
  const fill = {
    ...(!kept?.display_name &&
      old?.display_name && { display_name: old.display_name }),
    ...(!kept?.interests?.length &&
      old?.interests?.length && { interests: old.interests }),
  };
  if (Object.keys(fill).length > 0)
    await admin.from("profiles").update(fill).eq("id", into);

  const { error } = await admin.auth.admin.deleteUser(from);
  if (error) throw new Error(`joinPassports: ${error.message}`);
}

/** Rewards already handed out stay used: they join as the next rounds. */
async function moveRedemptions(
  admin: SupabaseClient,
  from: string,
  into: string,
): Promise<void> {
  const { data, error } = await admin
    .from("redemptions")
    .select("id, reward_id, visitor_id")
    .in("visitor_id", [from, into])
    .order("round");
  if (error) throw new Error(`joinPassports: ${error.message}`);
  const rows = data ?? [];
  const rounds = new Map<string, number>();
  for (const r of rows)
    if (r.visitor_id === into)
      rounds.set(r.reward_id, (rounds.get(r.reward_id) ?? 0) + 1);
  for (const r of rows) {
    if (r.visitor_id !== from) continue;
    const round = (rounds.get(r.reward_id) ?? 0) + 1;
    rounds.set(r.reward_id, round);
    const { error: moveError } = await admin
      .from("redemptions")
      .update({ visitor_id: into, round })
      .eq("id", r.id);
    if (moveError) throw new Error(`joinPassports: ${moveError.message}`);
  }
}

/** Follows and conversations with hosts. */
async function moveNetwork(
  admin: SupabaseClient,
  from: string,
  into: string,
): Promise<void> {
  const { data: follows, error } = await admin
    .from("follows")
    .select("host_id, created_at")
    .eq("visitor_id", from);
  if (error) throw new Error(`joinPassports: ${error.message}`);
  if (follows.length > 0) {
    const { error: followError } = await admin.from("follows").upsert(
      follows.map((f) => ({ ...f, visitor_id: into })),
      { onConflict: "visitor_id,host_id", ignoreDuplicates: true },
    );
    if (followError) throw new Error(`joinPassports: ${followError.message}`);
  }
  for (const [table, column] of [
    ["enquiries", "visitor_id"],
    ["enquiry_messages", "sender_id"],
  ] as const) {
    const { error: moveError } = await admin
      .from(table)
      .update({ [column]: into })
      .eq(column, from);
    if (moveError) throw new Error(`joinPassports: ${moveError.message}`);
  }
}

/** A story counts once, whichever phone it was heard on. */
async function moveListens(
  admin: SupabaseClient,
  from: string,
  into: string,
): Promise<void> {
  const { data, error } = await admin
    .from("story_listens")
    .select("story_id, first_listened_at")
    .eq("visitor_id", from);
  if (error) throw new Error(`joinPassports: ${error.message}`);
  if (data.length === 0) return;
  const { error: moveError } = await admin.from("story_listens").upsert(
    data.map((l) => ({ ...l, visitor_id: into })),
    { onConflict: "visitor_id,story_id", ignoreDuplicates: true },
  );
  if (moveError) throw new Error(`joinPassports: ${moveError.message}`);
}
