"use server";

import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireManagedHost, type HostAccess } from "@/lib/auth/require-host";
import { setCategories } from "@/lib/hosts/host-fields";
import { takeAttempt } from "@/lib/limits";
import {
  MAX_AUDIO_BYTES,
  MAX_PHOTO_BYTES,
  MAX_VOICE_NOTE_S,
} from "@/lib/media/limits";
import { sniffAudio, sniffImage, type MediaType } from "@/lib/media/sniff";
import { parseAmount } from "@/lib/amount";
import { createAdminClient } from "@/lib/supabase/admin";
import { bothLanguages, cleanText } from "@/lib/validation";

/** What a host (or a family member) can change about their own page. */

export type ManageError =
  | "title"
  | "price"
  | "stamps"
  | "categories"
  | "tooLong"
  | "story"
  | "photo"
  | "audio"
  | "rate_limited"
  | "failed";
export type ManageResult = { ok: true } | { ok: false; error: ManageError };

const fail = (error: ManageError): ManageResult => ({ ok: false, error });

/** Runs a change with the secret key, after the caller was checked. */
async function change(
  { viewer }: HostAccess,
  name: string,
  work: (admin: SupabaseClient) => Promise<ManageResult>,
): Promise<ManageResult> {
  try {
    const admin = createAdminClient();
    if (!(await takeAttempt(admin, `manage:${viewer.userId}`, 60, 10 * 60)))
      return fail("rate_limited");
    const result = await work(admin);
    if (result.ok) revalidatePath("/[locale]", "layout");
    return result;
  } catch (e) {
    console.error(name, e);
    return fail("failed");
  }
}

function must(error: { message: string } | null): ManageResult {
  if (error) throw new Error(error.message);
  return { ok: true };
}

type Upload = MediaType & { bytes: Uint8Array };

/** null = no file sent; "bad" = too big or not a type we accept. */
async function readUpload(
  file: FormDataEntryValue | null,
  maxBytes: number,
  sniff: (bytes: Uint8Array) => MediaType | null,
): Promise<Upload | null | "bad"> {
  if (file === null) return null;
  if (!(file instanceof Blob) || file.size > maxBytes) return "bad";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  return type ? { ...type, bytes } : "bad";
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

const profileSchema = z.object({
  bioEn: cleanText(1000),
  bioAr: cleanText(1000),
  categoryIds: z.array(z.uuid()).min(1).max(6),
});

export async function saveProfile(input: unknown): Promise<ManageResult> {
  const access = await requireManagedHost(input);
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success)
    return fail(
      parsed.error.issues.some((i) => i.path[0] === "categoryIds")
        ? "categories"
        : "tooLong",
    );
  const v = parsed.data;
  return change(access, "saveProfile", async (admin) => {
    const { error } = await admin
      .from("hosts")
      .update({ bio_en: v.bioEn || null, bio_ar: v.bioAr || null })
      .eq("id", access.host.id);
    must(error);
    return (await setCategories(admin, access.host.id, v.categoryIds))
      ? { ok: true }
      : fail("categories");
  });
}

/** `photo` in the form: a picture. Left out: removes the current one. */
export async function savePhoto(formData: FormData): Promise<ManageResult> {
  const access = await requireManagedHost(formData);
  const photo = await readUpload(
    formData.get("photo"),
    MAX_PHOTO_BYTES,
    sniffImage,
  );
  if (photo === "bad") return fail("photo");

  return change(access, "savePhoto", async (admin) => {
    const bucket = admin.storage.from("host-photos");
    const { data: before, error: readError } = await admin
      .from("hosts")
      .select("photo_path")
      .eq("id", access.host.id)
      .single();
    if (readError) throw new Error(readError.message);

    let path: string | null = null;
    if (photo) {
      path = `${access.host.id}-${randomBytes(6).toString("hex")}.${photo.ext}`;
      const { error } = await bucket.upload(path, photo.bytes, {
        contentType: photo.mime,
        cacheControl: "31536000",
      });
      must(error);
    }
    const { error } = await admin
      .from("hosts")
      .update({ photo_path: path })
      .eq("id", access.host.id);
    if (error && path) await bucket.remove([path]);
    must(error);
    if (before.photo_path) await bucket.remove([before.photo_path]);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Offerings and rewards
// ---------------------------------------------------------------------------

const offeringSchema = z.object({
  id: z.uuid().nullable(),
  kind: z.enum(["product", "experience", "service"]),
  titleEn: cleanText(80),
  titleAr: cleanText(80),
  descriptionEn: cleanText(300),
  descriptionAr: cleanText(300),
  price: z.string().trim().max(20),
});

export async function saveOffering(input: unknown): Promise<ManageResult> {
  const access = await requireManagedHost(input);
  const parsed = offeringSchema.safeParse(input);
  if (!parsed.success) return fail("tooLong");
  const v = parsed.data;
  const title = bothLanguages(v.titleEn, v.titleAr);
  if (!title.en) return fail("title");
  const price = v.price ? parseAmount(v.price) : null;
  if (v.price && price === null) return fail("price");
  const description = bothLanguages(v.descriptionEn, v.descriptionAr);
  return saveRow(access, "offerings", v.id, {
    kind: v.kind,
    title_en: title.en,
    title_ar: title.ar,
    description_en: description.en || null,
    description_ar: description.ar || null,
    price_aed: price,
  });
}

const rewardSchema = z.object({
  id: z.uuid().nullable(),
  titleEn: cleanText(80),
  titleAr: cleanText(80),
  stampsRequired: z.unknown(),
});

export async function saveReward(input: unknown): Promise<ManageResult> {
  const access = await requireManagedHost(input);
  const parsed = rewardSchema.safeParse(input);
  if (!parsed.success) return fail("tooLong");
  const v = parsed.data;
  const title = bothLanguages(v.titleEn, v.titleAr);
  if (!title.en) return fail("title");
  const stamps = z.number().int().min(1).max(30).safeParse(v.stampsRequired);
  if (!stamps.success) return fail("stamps");
  return saveRow(access, "rewards", v.id, {
    title_en: title.en,
    title_ar: title.ar,
    stamps_required: stamps.data,
  });
}

/** Adds a row for this host, or changes one that belongs to it. */
async function saveRow(
  access: HostAccess,
  table: "offerings" | "rewards",
  id: string | null,
  fields: Record<string, unknown>,
): Promise<ManageResult> {
  const { host } = access;
  return change(access, `save ${table}`, async (admin) => {
    const { error } = id
      ? await admin
          .from(table)
          .update(fields)
          .eq("id", id)
          .eq("host_id", host.id)
      : await admin
          .from(table)
          .insert({ ...fields, host_id: host.id, is_sample: host.isSample });
    return must(error);
  });
}

const visibilitySchema = z.object({
  table: z.enum(["offerings", "rewards"]),
  id: z.uuid(),
  active: z.boolean(),
});

/** Hides an offering or reward from visitors, or shows it again. */
export async function setVisible(input: unknown): Promise<ManageResult> {
  const access = await requireManagedHost(input);
  const parsed = visibilitySchema.safeParse(input);
  if (!parsed.success) return fail("failed");
  const { table, id, active } = parsed.data;
  return saveRow(access, table, id, { active });
}

// ---------------------------------------------------------------------------
// Stories: always saved as "pending"; only an organiser can publish them.
// ---------------------------------------------------------------------------

const storySchema = z.object({
  titleEn: cleanText(120),
  titleAr: cleanText(120),
  textAr: cleanText(5000),
  textEn: cleanText(5000),
});

export async function saveStory(formData: FormData): Promise<ManageResult> {
  const access = await requireManagedHost(formData);
  const text = (name: string) => String(formData.get(name) ?? "");
  const parsed = storySchema.safeParse({
    titleEn: text("titleEn"),
    titleAr: text("titleAr"),
    textAr: text("textAr"),
    textEn: text("textEn"),
  });
  if (!parsed.success) return fail("tooLong");
  const v = parsed.data;
  const title = bothLanguages(v.titleEn, v.titleAr);
  if (!title.en) return fail("title");
  const audio = await readUpload(
    formData.get("audio"),
    MAX_AUDIO_BYTES,
    sniffAudio,
  );
  if (audio === "bad") return fail("audio");
  if (!audio && !v.textAr && !v.textEn) return fail("story");
  const seconds = Math.round(Number(formData.get("durationS")));
  const durationS =
    audio && seconds >= 1 && seconds <= MAX_VOICE_NOTE_S + 5 ? seconds : null;

  return change(access, "saveStory", async (admin) => {
    const { host, viewer } = access;
    const bucket = admin.storage.from("story-audio");
    let path: string | null = null;
    if (audio) {
      path = `${host.id}/${randomBytes(12).toString("hex")}.${audio.ext}`;
      const { error } = await bucket.upload(path, audio.bytes, {
        contentType: audio.mime,
      });
      must(error);
    }
    const { error } = await admin.from("stories").insert({
      host_id: host.id,
      contributed_by: viewer.userId,
      title_en: title.en,
      title_ar: title.ar,
      audio_path: path,
      duration_s: durationS,
      transcript_ar: v.textAr || null,
      subtitle_en: v.textEn || null,
      subtitle_status: v.textEn ? "draft" : "none",
      status: "pending",
      is_sample: host.isSample,
    });
    if (error && path) await bucket.remove([path]);
    return must(error);
  });
}

/** Takes back a story that isn't published. The recording is deleted too. */
export async function removeStory(input: unknown): Promise<ManageResult> {
  const access = await requireManagedHost(input);
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return fail("failed");
  return change(access, "removeStory", async (admin) => {
    const { data, error } = await admin
      .from("stories")
      .delete()
      .eq("id", parsed.data.id)
      .eq("host_id", access.host.id)
      .neq("status", "published")
      .select("audio_path")
      .maybeSingle();
    must(error);
    if (data?.audio_path)
      await admin.storage.from("story-audio").remove([data.audio_path]);
    return { ok: true };
  });
}
