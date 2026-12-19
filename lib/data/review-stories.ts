import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { dubaiDay } from "@/lib/time/dubai";
import type { ReviewStory, StoryStatus, SubtitleStatus } from "./types";

export const REVIEW_STORY_SELECT =
  "id, title_en, title_ar, status, is_sample, created_at, audio_path, transcript_ar, subtitle_en, subtitle_status, subtitle_translated";

type Row = Record<string, unknown>;

const text = (v: unknown) => (typeof v === "string" && v ? v : null);

/** Links to private recordings, by path. They stop working after an hour. */
export async function signAudio(
  admin: SupabaseClient,
  paths: unknown[],
): Promise<Map<string, string>> {
  const wanted = paths.map(text).filter((p) => p !== null);
  if (wanted.length === 0) return new Map();
  const { data, error } = await admin.storage
    .from("story-audio")
    .createSignedUrls(wanted, 60 * 60);
  if (error) console.error("signAudio", error.message);
  return new Map(
    (data ?? []).flatMap((f) =>
      f.path && f.signedUrl ? [[f.path, f.signedUrl] as const] : [],
    ),
  );
}

export function toReviewStory(
  r: Row,
  audioUrls: Map<string, string>,
): ReviewStory {
  return {
    id: String(r.id),
    title: { en: String(r.title_en), ar: String(r.title_ar) },
    status: r.status as StoryStatus,
    isSample: r.is_sample === true,
    day: dubaiDay(Date.parse(String(r.created_at))),
    audioUrl: audioUrls.get(text(r.audio_path) ?? "") ?? null,
    transcriptAr: text(r.transcript_ar),
    subtitleEn: text(r.subtitle_en),
    subtitleStatus: r.subtitle_status as SubtitleStatus,
    translated: r.subtitle_translated === true,
  };
}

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
    .select(REVIEW_STORY_SELECT)
    .eq("host_id", hostId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`loadReviewStories: ${error.message}`);
  const urls = await signAudio(
    admin,
    data.map((r) => r.audio_path),
  );
  return data.map((r) => toReviewStory(r, urls));
}
