import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { dubaiDay } from "@/lib/time/dubai";
import type { ReviewStory, StoryStatus } from "./types";

/**
 * Every story of a host with its content, whatever its status. Reads with the
 * secret key: the caller must already have checked that the user is an admin or
 * manages this host.
 */
export async function loadReviewStories(
  admin: SupabaseClient,
  hostId: string,
): Promise<ReviewStory[]> {
  const { data, error } = await admin
    .from("stories")
    .select(
      "id, title_en, title_ar, status, is_sample, created_at, audio_path, transcript_ar, subtitle_en",
    )
    .eq("host_id", hostId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`loadReviewStories: ${error.message}`);
  return Promise.all(
    (data ?? []).map(async (r) => {
      let audioUrl: string | null = null;
      if (r.audio_path) {
        const { data: signed } = await admin.storage
          .from("story-audio")
          .createSignedUrl(r.audio_path, 60 * 60);
        audioUrl = signed?.signedUrl ?? null;
      }
      return {
        id: r.id,
        title: { en: r.title_en, ar: r.title_ar },
        status: r.status as StoryStatus,
        isSample: r.is_sample === true,
        day: dubaiDay(Date.parse(r.created_at)),
        audioUrl,
        transcriptAr: r.transcript_ar ?? null,
        subtitleEn: r.subtitle_en ?? null,
      };
    }),
  );
}
