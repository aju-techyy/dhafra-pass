import "server-only";

import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { MAX_AUDIO_BYTES, MAX_VOICE_NOTE_S } from "@/lib/media/limits";
import { readUpload, type Upload } from "@/lib/media/read-upload";
import { sniffAudio } from "@/lib/media/sniff";
import { bothLanguages, cleanText } from "@/lib/validation";

// A new story, from a host's phone or from an organiser on their behalf.

export const MAX_STORY_TEXT = 5000;

const storySchema = z.object({
  titleEn: cleanText(120),
  titleAr: cleanText(120),
  textAr: cleanText(MAX_STORY_TEXT),
  textEn: cleanText(MAX_STORY_TEXT),
});

export type NewStory = {
  title: { en: string; ar: string };
  textAr: string;
  textEn: string;
  audio: Upload | null;
  durationS: number | null;
};

export type StoryFormError = "title" | "tooLong" | "audio" | "story";

/** Reads the form. A title, plus a recording or some text, is enough. */
export async function readStoryForm(
  formData: FormData,
): Promise<{ story: NewStory } | { error: StoryFormError }> {
  const text = (name: string) => String(formData.get(name) ?? "");
  const parsed = storySchema.safeParse({
    titleEn: text("titleEn"),
    titleAr: text("titleAr"),
    textAr: text("textAr"),
    textEn: text("textEn"),
  });
  if (!parsed.success) return { error: "tooLong" };
  const v = parsed.data;
  const title = bothLanguages(v.titleEn, v.titleAr);
  if (!title.en) return { error: "title" };
  const audio = await readUpload(
    formData.get("audio"),
    MAX_AUDIO_BYTES,
    sniffAudio,
  );
  if (audio === "bad") return { error: "audio" };
  if (!audio && !v.textAr && !v.textEn) return { error: "story" };
  const seconds = Math.round(Number(formData.get("durationS")));
  const durationS =
    audio && seconds >= 1 && seconds <= MAX_VOICE_NOTE_S + 5 ? seconds : null;
  return {
    story: { title, textAr: v.textAr, textEn: v.textEn, audio, durationS },
  };
}

/**
 * Stores the recording and the story. The caller must already have checked that
 * the user may add one to this host, and who may publish. Throws if it fails.
 */
export async function insertStory(
  admin: SupabaseClient,
  story: NewStory,
  {
    hostId,
    isSample,
    contributedBy,
    publish,
  }: {
    hostId: string;
    isSample: boolean;
    contributedBy: string;
    publish: boolean;
  },
): Promise<void> {
  const bucket = admin.storage.from("story-audio");
  let path: string | null = null;
  if (story.audio) {
    path = `${hostId}/${randomBytes(12).toString("hex")}.${story.audio.ext}`;
    const { error } = await bucket.upload(path, story.audio.bytes, {
      contentType: story.audio.mime,
    });
    if (error) throw new Error(error.message);
  }
  const { error } = await admin.from("stories").insert({
    host_id: hostId,
    contributed_by: contributedBy,
    title_en: story.title.en,
    title_ar: story.title.ar,
    audio_path: path,
    duration_s: story.durationS,
    transcript_ar: story.textAr || null,
    subtitle_en: story.textEn || null,
    subtitle_status: !story.textEn ? "none" : publish ? "approved" : "draft",
    status: publish ? "published" : "pending",
    is_sample: isSample,
  });
  if (error) {
    if (path) await bucket.remove([path]);
    throw new Error(error.message);
  }
}
