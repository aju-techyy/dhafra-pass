import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/** The story a stamp leads to, and whether there is a recording to listen to. */
export type FeaturedStory = { id: string; hasAudio: boolean };

/**
 * After a stamp: the host's first story this visitor hasn't heard yet, or their
 * first one. Null when there is none, or it couldn't be read: the stamp is
 * already saved, so this must never look like a failed claim.
 */
export async function getFeaturedStory(
  admin: SupabaseClient,
  visitorId: string,
  hostId: string,
): Promise<FeaturedStory | null> {
  const { data, error } = await admin
    .from("stories")
    .select("id, audio_path, story_listens(visitor_id)")
    .eq("host_id", hostId)
    .eq("status", "published")
    .eq("story_listens.visitor_id", visitorId)
    .order("sort")
    .order("created_at");
  if (error) {
    console.error("getFeaturedStory", error.message);
    return null;
  }
  const story = data.find((s) => s.story_listens.length === 0) ?? data[0];
  return story
    ? { id: String(story.id), hasAudio: Boolean(story.audio_path) }
    : null;
}
