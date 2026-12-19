import "server-only";

import { z } from "zod";
import { rewardProgress, type RewardProgress } from "@/lib/rewards/progress";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { HOST_SUMMARY_SELECT, mapHostSummary } from "./mappers";
import { signAudio } from "./review-stories";
import type { Bilingual, HostSummary, OfferingKind } from "./types";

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
  /** The English started as a machine translation (checked by a person). */
  translated: boolean;
  audioUrl: string | null;
};

const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(80);

export function photoUrl(path: unknown): string | null {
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
    .order("sort")
    .order("created_at");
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
    .select(
      "id, transcript_ar, subtitle_en, subtitle_status, subtitle_translated, audio_path",
    )
    .eq("host_id", hostId)
    .eq("status", "published")
    .in(
      "id",
      stories.map((s) => s.id),
    );
  if (error) throw new Error(`getUnlockedStories: ${error.message}`);
  const byId = new Map((data ?? []).map((r) => [r.id as string, r]));

  const urls = await signAudio(
    admin,
    (data ?? []).map((r) => r.audio_path),
  );
  return stories.map((meta) => {
    const row = byId.get(meta.id);
    // Only subtitles a person has approved are shown.
    const approved = row?.subtitle_status === "approved";
    return {
      ...meta,
      transcriptAr: row?.transcript_ar ?? null,
      subtitleEn: approved ? (row.subtitle_en ?? null) : null,
      translated: approved && row.subtitle_translated === true,
      audioUrl: urls.get(row?.audio_path ?? "") ?? null,
    };
  });
}

/** Which of these stories the visitor has heard or read (RLS: own rows). */
export async function getHeardStoryIds(
  userId: string,
  storyIds: string[],
): Promise<Set<string>> {
  if (storyIds.length === 0) return new Set();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("story_listens")
    .select("story_id")
    .eq("visitor_id", userId)
    .in("story_id", storyIds);
  if (error) console.error("getHeardStoryIds", error.message);
  return new Set((data ?? []).map((r) => String(r.story_id)));
}

export type OfferingView = {
  id: string;
  title: Bilingual;
  description: Bilingual;
  kind: OfferingKind;
  priceAed: number | null;
  isSample: boolean;
};

/** What this host offers, for their public profile. */
export async function getOfferings(hostId: string): Promise<OfferingView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("offerings")
    .select(
      "id, kind, title_en, title_ar, description_en, description_ar, price_aed, is_sample",
    )
    .eq("host_id", hostId)
    .eq("active", true)
    .order("created_at");
  if (error) throw new Error(`getOfferings: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    title: { en: r.title_en, ar: r.title_ar },
    description: { en: r.description_en ?? "", ar: r.description_ar ?? "" },
    kind: r.kind as OfferingKind,
    priceAed: r.price_aed === null ? null : Number(r.price_aed),
    isSample: r.is_sample === true,
  }));
}

export type RewardView = {
  id: string;
  title: Bilingual;
  isSample: boolean;
} & RewardProgress;

/** This host's rewards and how far the viewer is (RLS: own stamps and redemptions). */
export async function getMyRewards(
  hostId: string,
  userId: string | null,
): Promise<RewardView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rewards")
    .select("id, title_en, title_ar, stamps_required, is_sample")
    .eq("host_id", hostId)
    .eq("active", true)
    .order("stamps_required");
  if (error) throw new Error(`getMyRewards: ${error.message}`);
  const rewards = data ?? [];
  if (rewards.length === 0) return [];

  let stampDays = 0;
  let redeemed: string[] = [];
  if (userId) {
    const [stamps, redemptions] = await Promise.all([
      supabase
        .from("stamps")
        .select("id", { count: "exact", head: true })
        .eq("visitor_id", userId)
        .eq("host_id", hostId),
      supabase
        .from("redemptions")
        .select("reward_id")
        .eq("visitor_id", userId)
        .in(
          "reward_id",
          rewards.map((r) => r.id),
        ),
    ]);
    stampDays = stamps.count ?? 0; // one stamp per host per day
    redeemed = (redemptions.data ?? []).map((r) => String(r.reward_id));
  }
  return rewards.map((r) => ({
    id: r.id,
    title: { en: r.title_en, ar: r.title_ar },
    isSample: r.is_sample === true,
    ...rewardProgress(
      r.stamps_required,
      stampDays,
      redeemed.filter((id) => id === r.id).length,
    ),
  }));
}
