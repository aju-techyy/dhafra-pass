"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ManageError, ManageResult } from "@/lib/actions/host-manage";
import { requireAdmin } from "@/lib/auth/require-admin";
import { EVENT_COLORS, eventPeriod } from "@/lib/events/event-form";
import { freeSlug } from "@/lib/hosts/host-fields";
import { ACHIEVEMENT_ICONS } from "@/lib/progress/icons";
import {
  ACHIEVEMENT_TYPES,
  buildRule,
  COLLECTION_KINDS,
  typeOfKind,
} from "@/lib/progress/rule-form";
import { createAdminClient } from "@/lib/supabase/admin";
import { bothLanguages, cleanText } from "@/lib/validation";

/**
 * Events, collections and achievements, saved from the organiser forms. The
 * forms send plain fields; the rule itself is always built here.
 */

const fail = (error: ManageError): ManageResult => ({ ok: false, error });
const read = (form: FormData, name: string) => String(form.get(name) ?? "");

async function save(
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

type Table = "events" | "collections" | "achievements";

/** Updates a row, or adds one with a web address of its own. Returns its id. */
async function write(
  admin: SupabaseClient,
  table: Table,
  id: string,
  row: Record<string, unknown> & { name_en: string },
): Promise<string> {
  if (id) {
    const { data, error } = await admin
      .from(table)
      .update(row)
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return data.id;
  }
  let sort = {};
  if (table !== "events") {
    const { data, error } = await admin
      .from(table)
      .select("sort")
      .order("sort", { ascending: false })
      .limit(1);
    if (error) throw new Error(error.message);
    sort = { sort: (data[0]?.sort ?? 0) + 1 }; // new ones go last
  }
  const { data, error } = await admin
    .from(table)
    .insert({
      ...row,
      ...sort,
      slug: await freeSlug(admin, row.name_en, table),
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

const idSchema = z.union([z.uuid(), z.literal("")]);

/** The fields every form has. One language is enough. */
function readTexts(
  form: FormData,
  nameMax: number,
):
  | { ok: true; id: string; row: Record<string, string> & { name_en: string } }
  | { ok: false; error: ManageError } {
  const parsed = z
    .object({
      nameEn: cleanText(nameMax),
      nameAr: cleanText(nameMax),
      descriptionEn: cleanText(300),
      descriptionAr: cleanText(300),
    })
    .safeParse({
      nameEn: read(form, "nameEn"),
      nameAr: read(form, "nameAr"),
      descriptionEn: read(form, "descriptionEn"),
      descriptionAr: read(form, "descriptionAr"),
    });
  if (!parsed.success) return { ok: false, error: "tooLong" };
  const id = idSchema.safeParse(read(form, "id"));
  if (!id.success) return { ok: false, error: "failed" };
  const v = parsed.data;
  const name = bothLanguages(v.nameEn, v.nameAr);
  if (!name.en) return { ok: false, error: "title" };
  const description = bothLanguages(v.descriptionEn, v.descriptionAr);
  return {
    ok: true,
    id: id.data,
    row: {
      name_en: name.en,
      name_ar: name.ar,
      description_en: description.en,
      description_ar: description.ar,
    },
  };
}

export async function saveEvent(form: FormData): Promise<ManageResult> {
  await requireAdmin();
  const texts = readTexts(form, 80);
  if (!texts.ok) return fail(texts.error);
  const period = eventPeriod(read(form, "firstDay"), read(form, "lastDay"));
  if (!period) return fail("dates");
  const rest = z
    .object({ townId: idSchema, color: z.enum(EVENT_COLORS) })
    .safeParse({ townId: read(form, "townId"), color: read(form, "color") });
  if (!rest.success) return fail("failed");

  return save("saveEvent", async (admin) => {
    await write(admin, "events", texts.id, {
      name_en: texts.row.name_en,
      name_ar: texts.row.name_ar,
      starts_at: period.startsAt,
      ends_at: period.endsAt,
      town_id: rest.data.townId || null,
      color_token: rest.data.color,
    });
    return { ok: true };
  });
}

/** Checks that the events a rule names exist; returns the one that ends last. */
async function lastEvent(
  admin: SupabaseClient,
  slugs: string[],
): Promise<string | null> {
  const { data, error } = await admin
    .from("events")
    .select("id")
    .in("slug", slugs)
    .order("ends_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data.length === slugs.length ? data[0].id : null;
}

const ruleFrom = (form: FormData, type: string) =>
  buildRule({
    type,
    min: read(form, "min"),
    category: read(form, "category"),
    events: form.getAll("events").map(String),
  });

export async function saveCollection(form: FormData): Promise<ManageResult> {
  await requireAdmin();
  const texts = readTexts(form, 80);
  if (!texts.ok) return fail(texts.error);
  const kind = z.enum(COLLECTION_KINDS).safeParse(read(form, "kind"));
  if (!kind.success) return fail("failed");
  const built = ruleFrom(form, typeOfKind(kind.data));
  if (!built.ok) return fail(built.error);
  const { rule } = built;
  if (rule.type === "distinct_hosts" && !rule.category)
    return fail("categories");

  const hosts = z
    .array(z.uuid())
    .max(200)
    .safeParse(rule.type === "curated" ? form.getAll("hostIds") : []);
  if (!hosts.success) return fail("failed");
  const hostIds = [...new Set(hosts.data)];
  if (rule.type === "curated") {
    if (hostIds.length === 0) return fail("hosts");
    if (rule.min > hostIds.length) return fail("min");
  }

  return save("saveCollection", async (admin) => {
    let eventId: string | null = null;
    if (rule.type === "event_stamps") {
      eventId = await lastEvent(admin, [rule.event].flat());
      if (!eventId) return fail("events");
    }
    const id = await write(admin, "collections", texts.id, {
      ...texts.row,
      kind: kind.data,
      rule,
      event_id: eventId, // gives the collection its colour and dates
      active: form.get("active") === "on",
    });
    // Add first, then remove, so a failure never empties a collection.
    if (hostIds.length > 0) {
      const { error } = await admin.from("collection_hosts").upsert(
        hostIds.map((host_id) => ({ collection_id: id, host_id })),
        { onConflict: "collection_id,host_id", ignoreDuplicates: true },
      );
      if (error) throw new Error(error.message);
    }
    let others = admin
      .from("collection_hosts")
      .delete()
      .eq("collection_id", id);
    if (hostIds.length > 0)
      others = others.not("host_id", "in", `(${hostIds.join(",")})`);
    const { error } = await others;
    if (error) throw new Error(error.message);
    return { ok: true };
  });
}

export async function saveAchievement(form: FormData): Promise<ManageResult> {
  await requireAdmin();
  const texts = readTexts(form, 80);
  if (!texts.ok) return fail(texts.error);
  const picked = z
    .object({
      type: z.enum(ACHIEVEMENT_TYPES),
      icon: z.enum(ACHIEVEMENT_ICONS),
    })
    .safeParse({ type: read(form, "type"), icon: read(form, "icon") });
  if (!picked.success) return fail("failed");
  const built = ruleFrom(form, picked.data.type);
  if (!built.ok) return fail(built.error);
  const { rule } = built;

  return save("saveAchievement", async (admin) => {
    if (
      rule.type === "event_stamps" &&
      !(await lastEvent(admin, [rule.event].flat()))
    )
      return fail("events");
    await write(admin, "achievements", texts.id, {
      ...texts.row,
      icon: picked.data.icon,
      rule,
      active: form.get("active") === "on",
    });
    return { ok: true };
  });
}
