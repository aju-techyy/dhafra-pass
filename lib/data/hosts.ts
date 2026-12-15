import "server-only";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { HOST_SUMMARY_SELECT, mapHostSummary } from "./mappers";
import type { Bilingual, HostSummary } from "./types";

export type HostProfile = HostSummary & {
  bio: Bilingual;
  photoUrl: string | null;
};

export type StoryMeta = {
  id: string;
  title: Bilingual;
  durationS: number | null;
  isSample: boolean;
};

export type UnlockedStory = StoryMeta & {
  transcriptAr: string | null;
  subtitleEn: string | null;
  audioUrl: string | null;
};

const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(80);

function photoUrl(path: unknown): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (typeof path !== "string" || !path || !base) return null;
  return `${base}/storage/v1/object/public/host-photos/${encodeURIComponent(path)}`;
}

/** Public host profile by slug (RLS: approved hosts, or hosts the viewer manages/admins). */
export async function getHostProfile(
  slug: string,
): Promise<HostProfile | null> {
  if (!slugSchema.safeParse(slug).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hosts")
    .select(`${HOST_SUMMARY_SELECT}, bio_en, bio_ar, photo_path`)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(`getHostProfile: ${error.message}`);
  const summary = mapHostSummary(data);
  if (!summary || !data) return null;
  return {
    ...summary,
    bio: { en: data.bio_en ?? "", ar: data.bio_ar ?? "" },
    photoUrl: photoUrl(data.photo_path),
  };
}

/** Published story titles (metadata columns only; readable by anyone). */
export async function getStoryList(hostId: string): Promise<StoryMeta[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stories")
    .select("id, title_en, title_ar, duration_s, is_sample, sort")
    .eq("host_id", hostId)
    .eq("status", "published")
    .order("sort");
  if (error) throw new Error(`getStoryList: ${error.message}`);
  return (data ?? []).map((s) => ({
    id: s.id,
    title: { en: s.title_en, ar: s.title_ar },
    durationS: s.duration_s,
    isSample: s.is_sample === true,
  }));
}

/** The viewer's most recent stamp day with this host, or null (RLS: own stamps). */
export async function getMyLastStampDay(
  userId: string,
  hostId: string,
): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("stamps")
    .select("stamp_day")
    .eq("visitor_id", userId)
    .eq("host_id", hostId)
    .order("stamp_day", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.stamp_day ?? null;
}

/**
 * Story content for a visitor who HAS a stamp from this host. The caller must
 * have checked the stamp first; this reads with the secret key because the
 * transcript columns aren't readable through the API.
 */
export async function getUnlockedStories(
  hostId: string,
  stories: StoryMeta[],
): Promise<UnlockedStory[]> {
  if (stories.length === 0) return [];
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("stories")
    .select("id, transcript_ar, subtitle_en, subtitle_status, audio_path")
    .eq("host_id", hostId)
    .eq("status", "published")
    .in(
      "id",
      stories.map((s) => s.id),
    );
  if (error) throw new Error(`getUnlockedStories: ${error.message}`);
  const byId = new Map((data ?? []).map((r) => [r.id as string, r]));

  return Promise.all(
    stories.map(async (meta) => {
      const row = byId.get(meta.id);
      let audioUrl: string | null = null;
      if (row?.audio_path) {
        const { data: signed } = await admin.storage
          .from("story-audio")
          .createSignedUrl(row.audio_path as string, 60 * 60);
        audioUrl = signed?.signedUrl ?? null;
      }
      return {
        ...meta,
        transcriptAr: (row?.transcript_ar as string | null) ?? null,
        // Only subtitles a person has approved are shown.
        subtitleEn:
          row?.subtitle_status === "approved"
            ? ((row.subtitle_en as string | null) ?? null)
            : null,
        audioUrl,
      };
    }),
  );
}
