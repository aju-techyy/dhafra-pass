"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ManageError, ManageResult } from "@/lib/actions/host-manage";
import { requireAdmin } from "@/lib/auth/require-admin";
import { one } from "@/lib/data/mappers";
import { takeAttempt } from "@/lib/limits";
import {
  insertStory,
  MAX_STORY_TEXT,
  readStoryForm,
} from "@/lib/stories/new-story";
import { canTranslate, translateStory } from "@/lib/stories/translate";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanText } from "@/lib/validation";

/** What organisers do with stories: add, review, and look after the English. */

const fail = (error: ManageError): ManageResult => ({ ok: false, error });

async function change(
  name: string,
  work: (admin: SupabaseClient) => Promise<ManageResult>,
): Promise<ManageResult> {
  try {
    const result = await work(createAdminClient());
    if (result.ok) revalidatePath("/[locale]", "layout");
    return result;
  } catch (e) {
    console.error(name, e);
    return fail("failed");
  }
}

/** A story told by a host and sent in by an organiser. */
export async function addStory(formData: FormData): Promise<ManageResult> {
  const viewer = await requireAdmin();
  const hostId = z.uuid().safeParse(formData.get("hostId"));
  if (!hostId.success) return fail("host");
  const read = await readStoryForm(formData);
  if ("error" in read) return fail(read.error);

  return change("addStory", async (admin) => {
    const { data: host, error } = await admin
      .from("hosts")
      .select("id, is_sample")
      .eq("id", hostId.data)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!host) return fail("host");
    await insertStory(admin, read.story, {
      hostId: host.id,
      isSample: host.is_sample === true,
      contributedBy: viewer.userId,
      publish: formData.get("publish") === "on",
    });
    return { ok: true };
  });
}

const reviewSchema = z.object({
  storyId: z.uuid(),
  status: z.enum(["published", "rejected"]),
});

/**
 * Publishes or rejects a story. Publishing approves English a person wrote, as
 * the organiser has it on screen. A machine draft always needs its own approval.
 */
export async function reviewStory(input: unknown): Promise<ManageResult> {
  await requireAdmin();
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return fail("failed");
  const { storyId, status } = parsed.data;
  return change("reviewStory", async (admin) => {
    if (status === "published") {
      const { error } = await admin
        .from("stories")
        .update({ subtitle_status: "approved" })
        .eq("id", storyId)
        .eq("subtitle_status", "draft")
        .eq("subtitle_translated", false);
      if (error) throw new Error(error.message);
    }
    const { data, error } = await admin
      .from("stories")
      .update({ status })
      .eq("id", storyId)
      .select("id");
    if (error) throw new Error(error.message);
    return data.length === 1 ? { ok: true } : fail("failed");
  });
}

const subtitleSchema = z.object({
  storyId: z.uuid(),
  text: cleanText(MAX_STORY_TEXT),
  approve: z.boolean(),
});

/** Saves the English text as a draft or approved. Empty text removes it. */
export async function saveSubtitle(input: unknown): Promise<ManageResult> {
  await requireAdmin();
  const parsed = subtitleSchema.safeParse(input);
  if (!parsed.success) return fail("tooLong");
  const { storyId, text, approve } = parsed.data;
  return change("saveSubtitle", async (admin) => {
    if (!text) {
      const { data: story, error } = await admin
        .from("stories")
        .select("audio_path, transcript_ar")
        .eq("id", storyId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      // Never leave a story with nothing in it.
      if (!story?.audio_path && !story?.transcript_ar) return fail("english");
    }
    const { data, error } = await admin
      .from("stories")
      .update(
        text
          ? {
              subtitle_en: text,
              subtitle_status: approve ? "approved" : "draft",
            }
          : {
              subtitle_en: null,
              subtitle_status: "none",
              subtitle_translated: false,
            },
      )
      .eq("id", storyId)
      .select("id");
    if (error) throw new Error(error.message);
    return data.length === 1 ? { ok: true } : fail("failed");
  });
}

/** A machine translation of the Arabic text, saved as a draft to check. */
export async function draftSubtitle(input: unknown): Promise<ManageResult> {
  const viewer = await requireAdmin();
  const parsed = z.object({ storyId: z.uuid() }).safeParse(input);
  if (!parsed.success || !canTranslate()) return fail("translate");
  const { storyId } = parsed.data;
  return change("draftSubtitle", async (admin) => {
    if (!(await takeAttempt(admin, `translate:${viewer.userId}`, 60, 60 * 60)))
      return fail("rate_limited");
    const { data: story, error } = await admin
      .from("stories")
      .select("transcript_ar, subtitle_en, host:hosts(name_en, name_ar)")
      .eq("id", storyId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!story?.transcript_ar || story.subtitle_en) return fail("translate");
    const host = one(story.host);

    let english: string;
    try {
      english = await translateStory(story.transcript_ar, {
        en: String(host?.name_en ?? ""),
        ar: String(host?.name_ar ?? ""),
      });
    } catch (e) {
      console.error("draftSubtitle", e);
      return fail("translate");
    }
    // Only if nobody has written one meanwhile.
    const { data, error: saveError } = await admin
      .from("stories")
      .update({
        subtitle_en: english.slice(0, MAX_STORY_TEXT),
        subtitle_status: "draft",
        subtitle_translated: true,
      })
      .eq("id", storyId)
      .is("subtitle_en", null)
      .select("id");
    if (saveError) throw new Error(saveError.message);
    return data.length === 1 ? { ok: true } : fail("translate");
  });
}
