import "server-only";

import { requireAdmin } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "./mappers";
import {
  REVIEW_STORY_SELECT,
  signAudio,
  toReviewStory,
} from "./review-stories";
import type { AdminStory, Bilingual, HostStatus, StoryStatus } from "./types";

// Like admin.ts: reads with the secret key, so each one checks role = admin first.

export const STORIES_SHOWN = 100;

/** Stories from every host, newest first. No status = all of them. */
export async function listStories(
  status: StoryStatus | null,
): Promise<AdminStory[]> {
  await requireAdmin();
  const admin = createAdminClient();
  let query = admin
    .from("stories")
    .select(`${REVIEW_STORY_SELECT}, host:hosts(id, name_en, name_ar, status)`);
  if (status) query = query.eq("status", status);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(STORIES_SHOWN);
  if (error) throw new Error(`listStories: ${error.message}`);
  const urls = await signAudio(
    admin,
    data.map((r) => r.audio_path),
  );
  return data.map((r) => {
    const host = one(r.host);
    return {
      ...toReviewStory(r, urls),
      host: host && {
        id: String(host.id),
        name: { en: String(host.name_en), ar: String(host.name_ar) },
        status: host.status as HostStatus,
      },
    };
  });
}

/** How many stories there are in each status. */
export async function countStories(): Promise<Record<StoryStatus, number>> {
  await requireAdmin();
  const admin = createAdminClient();
  const count = async (status: StoryStatus) => {
    const { count: n, error } = await admin
      .from("stories")
      .select("id", { count: "exact", head: true })
      .eq("status", status);
    if (error) throw new Error(`countStories: ${error.message}`);
    return n ?? 0;
  };
  const [pending, published, rejected] = await Promise.all([
    count("pending"),
    count("published"),
    count("rejected"),
  ]);
  return { pending, published, rejected };
}

export type HostChoice = { id: string; name: Bilingual; town: Bilingual };

/** Hosts an organiser can add a story for. */
export async function listHostChoices(): Promise<HostChoice[]> {
  await requireAdmin();
  const { data, error } = await createAdminClient()
    .from("hosts")
    .select("id, name_en, name_ar, town:towns(name_en, name_ar)")
    .neq("status", "suspended")
    .order("name_en");
  if (error) throw new Error(`listHostChoices: ${error.message}`);
  return data.map((r) => {
    const town = one(r.town);
    return {
      id: String(r.id),
      name: { en: String(r.name_en), ar: String(r.name_ar) },
      town: {
        en: String(town?.name_en ?? ""),
        ar: String(town?.name_ar ?? ""),
      },
    };
  });
}
