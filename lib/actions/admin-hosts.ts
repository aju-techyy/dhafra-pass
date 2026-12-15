"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer } from "@/lib/auth/viewer";
import {
  hashPairingToken,
  newPairingToken,
  PAIRING_TTL_MS,
} from "@/lib/pairing/tokens";
import { createAdminClient } from "@/lib/supabase/admin";

/** Every admin action re-checks the role on the server (never trust the UI). */
async function requireAdmin() {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "admin") throw new Error("Not authorised");
  return viewer;
}

const clean = (max: number) =>
  z
    .string()
    .transform((s) =>
      s
        .normalize("NFC")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim(),
    )
    .pipe(z.string().max(max));

const hostSchema = z
  .object({
    hostId: z.union([z.uuid(), z.literal("")]),
    nameEn: clean(80).pipe(z.string().min(1)),
    nameAr: clean(80).pipe(z.string().min(1)),
    bioEn: clean(1000),
    bioAr: clean(1000),
    townId: z.uuid(),
    categoryIds: z.array(z.uuid()).min(1).max(6),
    isYoung: z.boolean(),
    approved: z.boolean(),
    storyTitleEn: clean(120),
    storyTitleAr: clean(120),
    storyTextAr: clean(5000),
    storyTextEn: clean(5000),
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
  errors?: Partial<
    Record<
      | "nameEn"
      | "nameAr"
      | "bioEn"
      | "bioAr"
      | "townId"
      | "categoryIds"
      | "story"
      | "form",
      "required" | "tooLong" | "categories" | "story" | "generic"
    >
  >;
  hostId?: string;
  savedAt?: number;
};

function slugBase(nameEn: string): string {
  const base = nameEn
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "host";
}

export async function saveHost(
  _prev: HostFormState,
  formData: FormData,
): Promise<HostFormState> {
  const viewer = await requireAdmin();

  const parsed = hostSchema.safeParse({
    hostId: String(formData.get("hostId") ?? ""),
    nameEn: String(formData.get("nameEn") ?? ""),
    nameAr: String(formData.get("nameAr") ?? ""),
    bioEn: String(formData.get("bioEn") ?? ""),
    bioAr: String(formData.get("bioAr") ?? ""),
    townId: String(formData.get("townId") ?? ""),
    categoryIds: formData.getAll("categoryIds").map(String),
    isYoung: formData.get("isYoung") === "on",
    approved: formData.get("approved") === "on",
    storyTitleEn: String(formData.get("storyTitleEn") ?? ""),
    storyTitleAr: String(formData.get("storyTitleAr") ?? ""),
    storyTextAr: String(formData.get("storyTextAr") ?? ""),
    storyTextEn: String(formData.get("storyTextEn") ?? ""),
  });

  if (!parsed.success) {
    const errors: HostFormState["errors"] = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form") as keyof NonNullable<
        HostFormState["errors"]
      >;
      if (errors[field]) continue;
      if (field === "categoryIds") errors[field] = "categories";
      else if (field === "story") errors[field] = "story";
      else if (issue.code === "too_big") errors[field] = "tooLong";
      else errors[field] = "required";
    }
    return { ok: false, errors };
  }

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
    let slug = slugBase(v.nameEn);
    const { data: taken } = await admin
      .from("hosts")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    if (taken) slug = `${slug}-${randomBytes(2).toString("hex")}`;
    const { data, error } = await admin
      .from("hosts")
      .insert({ ...fields, slug, is_sample: false, created_by: viewer.userId })
      .select("id")
      .single();
    if (error || !data) return { ok: false, errors: { form: "generic" } };
    hostId = data.id;
  }

  // Categories: replace the set.
  await admin.from("host_categories").delete().eq("host_id", hostId);
  const { error: catError } = await admin
    .from("host_categories")
    .insert(
      v.categoryIds.map((category_id) => ({ host_id: hostId, category_id })),
    );
  if (catError)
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

/** One-time pairing token (15 min). Only its hash is stored; the raw token goes into the QR. */
export async function createPairingToken(
  input: unknown,
): Promise<{ ok: true; token: string; expiresAt: number } | { ok: false }> {
  const viewer = await requireAdmin();
  const parsed = z.object({ hostId: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false };

  const token = newPairingToken();
  const expiresAt = Date.now() + PAIRING_TTL_MS;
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
