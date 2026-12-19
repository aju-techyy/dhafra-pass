"use server";

import { z } from "zod";
import { requireVisitor } from "@/lib/auth/require-visitor";
import { one } from "@/lib/data/mappers";
import { recordProgress, type EarnedNow } from "@/lib/data/progress";
import { tellImpactBoards } from "@/lib/impact/notify";
import { takeAttempt } from "@/lib/limits";
import { createAdminClient } from "@/lib/supabase/admin";

export type ListenResult =
  { ok: true; earned: EarnedNow } | { ok: false; error: "failed" };

const FAILED: ListenResult = { ok: false, error: "failed" };
const NOTHING: EarnedNow = { collections: [], achievements: [] };

/**
 * The visitor played a story's recording or opened its text. Counted once per
 * story, and only with a stamp from that host. Returns what it completed.
 */
export async function recordListen(input: unknown): Promise<ListenResult> {
  const viewer = await requireVisitor();
  const parsed = z.object({ storyId: z.uuid() }).safeParse(input);
  if (!parsed.success) return FAILED;
  const { storyId } = parsed.data;
  try {
    const admin = createAdminClient();
    if (!(await takeAttempt(admin, `listen:${viewer.userId}`, 120, 10 * 60)))
      return FAILED;

    const { data: story, error } = await admin
      .from("stories")
      .select("host_id, host:hosts(status)")
      .eq("id", storyId)
      .eq("status", "published")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!story?.host_id || one(story.host)?.status !== "approved")
      return FAILED;

    const { count, error: stampError } = await admin
      .from("stamps")
      .select("id", { count: "exact", head: true })
      .eq("visitor_id", viewer.userId)
      .eq("host_id", story.host_id);
    if (stampError) throw new Error(stampError.message);
    if (!count) return FAILED;

    const { data: added, error: listenError } = await admin
      .from("story_listens")
      .upsert(
        { visitor_id: viewer.userId, story_id: storyId },
        { onConflict: "visitor_id,story_id", ignoreDuplicates: true },
      )
      .select("story_id");
    if (listenError) throw new Error(listenError.message);
    if (added.length === 0) return { ok: true, earned: NOTHING };
    tellImpactBoards();

    // The listen is saved. If this fails, the next stamp or story picks it up.
    const earned = await recordProgress(admin, viewer.userId).catch((e) => {
      console.error("recordListen progress", e);
      return NOTHING;
    });
    return { ok: true, earned };
  } catch (e) {
    console.error("recordListen", e);
    return FAILED;
  }
}
