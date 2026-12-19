"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { visitorCodeSecret } from "@/lib/crypto/visitor-code";
import {
  fieldErrors,
  freeSlug,
  hostFieldsShape,
  readHostFields,
  setCategories,
  type FieldErrorCode,
} from "@/lib/hosts/host-fields";
import { takeAttempt } from "@/lib/limits";
import { normalisePhone } from "@/lib/pairing/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { bothLanguages } from "@/lib/validation";

/**
 * "Become a host" online. Public, so it only ever creates a host that is waiting
 * for approval: invisible to visitors and unable to give stamps.
 */

const applySchema = z
  .object({
    ...hostFieldsShape,
    phone: z.string().max(40).transform(normalisePhone).pipe(z.string()),
  })
  .superRefine((v, ctx) => {
    if (!v.nameEn && !v.nameAr)
      ctx.addIssue({ code: "custom", path: ["nameAr"], message: "required" });
    const title = v.storyTitleEn || v.storyTitleAr;
    const text = v.storyTextAr || v.storyTextEn;
    if (Boolean(title) !== Boolean(text))
      ctx.addIssue({ code: "custom", path: ["story"], message: "story" });
  });

export type ApplyState = {
  ok: boolean;
  errors?: Partial<Record<string, FieldErrorCode>>;
};

/** Rate-limit key for this network. The address itself is never stored. */
async function networkKey(): Promise<string> {
  const forwarded = (await headers()).get("x-forwarded-for") ?? "unknown";
  const hash = createHmac("sha256", visitorCodeSecret())
    .update(`apply|${forwarded.split(",")[0].trim()}`)
    .digest("hex");
  return `apply:${hash.slice(0, 32)}`;
}

export async function applyToHost(
  _prev: ApplyState,
  formData: FormData,
): Promise<ApplyState> {
  // Hidden field that only bots fill in: pretend it worked.
  if (String(formData.get("website") ?? "")) return { ok: true };

  const parsed = applySchema.safeParse({
    ...readHostFields(formData),
    phone: String(formData.get("phone") ?? ""),
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const v = parsed.data;
  const admin = createAdminClient();
  let hostId: string | null = null;
  try {
    if (!(await takeAttempt(admin, await networkKey(), 10, 60 * 60)))
      return { ok: false, errors: { form: "rate_limited" } };

    const name = bothLanguages(v.nameEn, v.nameAr);
    const { data: host, error } = await admin
      .from("hosts")
      .insert({
        slug: await freeSlug(admin, name.en),
        name_en: name.en,
        name_ar: name.ar,
        bio_en: v.bioEn || null,
        bio_ar: v.bioAr || null,
        town_id: v.townId,
        is_young: v.isYoung,
        status: "pending",
        is_sample: false,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    hostId = host.id as string;

    const { error: contactError } = await admin
      .from("host_contacts")
      .insert({ host_id: hostId, phone: v.phone });
    if (contactError) throw new Error(contactError.message);
    if (!(await setCategories(admin, hostId, v.categoryIds)))
      throw new Error("categories not saved");

    if (v.storyTitleEn || v.storyTitleAr) {
      const title = bothLanguages(v.storyTitleEn, v.storyTitleAr);
      const { error: storyError } = await admin.from("stories").insert({
        host_id: hostId,
        title_en: title.en,
        title_ar: title.ar,
        transcript_ar: v.storyTextAr || null,
        subtitle_en: v.storyTextEn || null,
        subtitle_status: v.storyTextEn ? "draft" : "none",
        status: "pending",
      });
      if (storyError) throw new Error(storyError.message);
    }
    return { ok: true };
  } catch (e) {
    console.error("applyToHost", e);
    // Never leave half an application behind.
    if (hostId) await admin.from("hosts").delete().eq("id", hostId);
    return { ok: false, errors: { form: "generic" } };
  }
}
