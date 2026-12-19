import "server-only";

import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { cleanText } from "@/lib/validation";

// Fields shared by the organiser's host form and the online application.

export const hostFieldsShape = {
  nameEn: cleanText(80),
  nameAr: cleanText(80),
  bioEn: cleanText(1000),
  bioAr: cleanText(1000),
  townId: z.uuid(),
  categoryIds: z.array(z.uuid()).min(1).max(6),
  isYoung: z.boolean(),
  storyTitleEn: cleanText(120),
  storyTitleAr: cleanText(120),
  storyTextAr: cleanText(5000),
  storyTextEn: cleanText(5000),
};

export function readHostFields(formData: FormData) {
  const text = (name: string) => String(formData.get(name) ?? "");
  return {
    nameEn: text("nameEn"),
    nameAr: text("nameAr"),
    bioEn: text("bioEn"),
    bioAr: text("bioAr"),
    townId: text("townId"),
    categoryIds: formData.getAll("categoryIds").map(String),
    isYoung: formData.get("isYoung") === "on",
    storyTitleEn: text("storyTitleEn"),
    storyTitleAr: text("storyTitleAr"),
    storyTextAr: text("storyTextAr"),
    storyTextEn: text("storyTextEn"),
  };
}

export type FieldErrorCode =
  | "required"
  | "tooLong"
  | "categories"
  | "story"
  | "phone"
  | "rate_limited"
  | "generic";

/** First problem per field, as a code the form translates. */
export function fieldErrors(
  error: z.ZodError,
): Partial<Record<string, FieldErrorCode>> {
  const errors: Partial<Record<string, FieldErrorCode>> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    if (errors[field]) continue;
    if (field === "categoryIds") errors[field] = "categories";
    else if (field === "story" || field === "phone") errors[field] = field;
    else if (issue.code === "too_big") errors[field] = "tooLong";
    else errors[field] = "required";
  }
  return errors;
}

/** "Umm Saeed" → "umm-saeed". Names without Latin letters get the fallback. */
export function slugBase(nameEn: string, fallback = "host"): string {
  const base = nameEn
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return base || fallback;
}

export const withSuffix = (slug: string) =>
  `${slug}-${randomBytes(2).toString("hex")}`;

/** A free web address, e.g. "umm-saeed" or "umm-saeed-3f9a". */
export async function freeSlug(
  admin: SupabaseClient,
  nameEn: string,
  table: "hosts" | "events" | "collections" | "achievements" = "hosts",
): Promise<string> {
  const slug = slugBase(nameEn, table.replace(/s$/, ""));
  const { data: taken } = await admin
    .from(table)
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  return taken ? withSuffix(slug) : slug;
}

/** Replaces the set of categories. Returns false if it couldn't be saved. */
export async function setCategories(
  admin: SupabaseClient,
  hostId: string,
  categoryIds: string[],
): Promise<boolean> {
  // Add first, then remove the others, so a failure never leaves a host with none.
  const wanted = [...new Set(categoryIds)];
  const { error } = await admin.from("host_categories").upsert(
    wanted.map((category_id) => ({ host_id: hostId, category_id })),
    { onConflict: "host_id,category_id", ignoreDuplicates: true },
  );
  if (error) return false;
  const { error: removeError } = await admin
    .from("host_categories")
    .delete()
    .eq("host_id", hostId)
    .not("category_id", "in", `(${wanted.join(",")})`);
  return !removeError;
}
