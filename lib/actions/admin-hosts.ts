"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  fieldErrors,
  freeSlug,
  hostFieldsShape,
  readHostFields,
  setCategories,
  type FieldErrorCode,
} from "@/lib/hosts/host-fields";
import {
  hashPairingToken,
  newPairingToken,
  PAIRING_TTL_MS,
} from "@/lib/pairing/tokens";
import { createAdminClient } from "@/lib/supabase/admin";

const hostSchema = z
  .object({
    ...hostFieldsShape,
    nameEn: hostFieldsShape.nameEn.pipe(z.string().min(1)),
    nameAr: hostFieldsShape.nameAr.pipe(z.string().min(1)),
    hostId: z.union([z.uuid(), z.literal("")]),
    approved: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const anyStory =
      v.storyTitleEn || v.storyTitleAr || v.storyTextAr || v.storyTextEn;
    if (anyStory && (!v.storyTitleEn || !v.storyTitleAr || !v.storyTextAr)) {
      ctx.addIssue({ code: "custom", path: ["story"], message: "story" });
    }
  });

export type HostFormState = {
  ok: boolean;
  errors?: Partial<Record<string, FieldErrorCode>>;
  hostId?: string;
  savedAt?: number;
};

export async function saveHost(
  _prev: HostFormState,
  formData: FormData,
): Promise<HostFormState> {
  const viewer = await requireAdmin();

  const parsed = hostSchema.safeParse({
    ...readHostFields(formData),
    hostId: String(formData.get("hostId") ?? ""),
    approved: formData.get("approved") === "on",
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const v = parsed.data;
  const admin = createAdminClient();
  const fields = {
    name_en: v.nameEn,
    name_ar: v.nameAr,
    bio_en: v.bioEn || null,
    bio_ar: v.bioAr || null,
    town_id: v.townId,
    is_young: v.isYoung,
    status: v.approved ? "approved" : "pending",
  };

  let hostId = v.hostId;
  if (hostId) {
    const { error } = await admin.from("hosts").update(fields).eq("id", hostId);
    if (error) return { ok: false, errors: { form: "generic" } };
  } else {
    const { data, error } = await admin
      .from("hosts")
      .insert({
        ...fields,
        slug: await freeSlug(admin, v.nameEn),
        is_sample: false,
        created_by: viewer.userId,
      })
      .select("id")
      .single();
    if (error || !data) return { ok: false, errors: { form: "generic" } };
    hostId = data.id;
  }

  if (!(await setCategories(admin, hostId, v.categoryIds)))
    return { ok: false, errors: { categoryIds: "categories" }, hostId };

  // Optional story in the host's own words (organiser/family typed it in).
  if (v.storyTitleEn && v.storyTitleAr && v.storyTextAr) {
    const { error: storyError } = await admin.from("stories").insert({
      host_id: hostId,
      contributed_by: viewer.userId,
      title_en: v.storyTitleEn,
      title_ar: v.storyTitleAr,
      transcript_ar: v.storyTextAr,
      subtitle_en: v.storyTextEn || null,
      subtitle_status: v.storyTextEn ? "approved" : "none",
      status: "published",
      is_sample: false,
    });
    if (storyError) return { ok: false, errors: { story: "story" }, hostId };
  }

  revalidatePath("/[locale]/admin", "layout");
  return { ok: true, hostId, savedAt: Date.now() };
}

const statusSchema = z.object({
  hostId: z.uuid(),
  status: z.enum(["approved", "suspended"]),
});

export async function setHostStatus(input: unknown): Promise<{ ok: boolean }> {
  await requireAdmin();
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { error } = await createAdminClient()
    .from("hosts")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.hostId);
  revalidatePath("/[locale]/admin", "layout");
  return { ok: !error };
}

/**
 * One-time pairing token: 15 min for a QR shown in person, 24 h for a link sent
 * by message. Only its hash is stored; the raw token goes into the QR or link.
 */
export async function createPairingToken(
  input: unknown,
): Promise<{ ok: true; token: string; expiresAt: number } | { ok: false }> {
  const viewer = await requireAdmin();
  const parsed = z
    .object({ hostId: z.uuid(), via: z.enum(["qr", "link"]) })
    .safeParse(input);
  if (!parsed.success) return { ok: false };

  const token = newPairingToken();
  const expiresAt = Date.now() + PAIRING_TTL_MS[parsed.data.via];
  const { error } = await createAdminClient()
    .from("pairing_tokens")
    .insert({
      token_hash: hashPairingToken(token),
      host_id: parsed.data.hostId,
      expires_at: new Date(expiresAt).toISOString(),
      created_by: viewer.userId,
    });
  if (error) return { ok: false };
  return { ok: true, token, expiresAt };
}

const reviewSchema = z.object({
  storyId: z.uuid(),
  status: z.enum(["published", "rejected"]),
});

/** Publishes or rejects a story. Publishing approves the English text shown with it. */
export async function reviewStory(input: unknown): Promise<{ ok: boolean }> {
  await requireAdmin();
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { storyId, status } = parsed.data;
  const admin = createAdminClient();
  if (status === "published") {
    const { error } = await admin
      .from("stories")
      .update({ subtitle_status: "approved" })
      .eq("id", storyId)
      .eq("subtitle_status", "draft");
    if (error) return { ok: false };
  }
  const { data, error } = await admin
    .from("stories")
    .update({ status })
    .eq("id", storyId)
    .select("id");
  revalidatePath("/[locale]", "layout");
  return { ok: !error && (data ?? []).length === 1 };
}
