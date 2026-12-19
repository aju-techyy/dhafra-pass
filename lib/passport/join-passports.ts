import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { refreshProgress } from "@/lib/data/progress";

/**
 * A visitor collected stamps on a second phone, then opened their kept passport
 * there: move those stamps into it and remove the temporary passport.
 *
 * Both ids must come from verified sessions of the same browser, and `from` must
 * be an anonymous passport. Nothing is deleted unless every stamp was moved.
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
    await refreshProgress(into);
  }

  const { data: names } = await admin
    .from("profiles")
    .select("id, display_name")
    .in("id", [from, into]);
  const name = (id: string) =>
    names?.find((p) => p.id === id)?.display_name as string | null | undefined;
  if (!name(into) && name(from)) {
    await admin
      .from("profiles")
      .update({ display_name: name(from) })
      .eq("id", into);
  }

  const { error } = await admin.auth.admin.deleteUser(from);
  if (error) throw new Error(`joinPassports: ${error.message}`);
}
