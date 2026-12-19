"use server";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/require-admin";
import { loadFormOptions } from "@/lib/data/form-options";
import type { Bilingual } from "@/lib/data/types";
import { slugBase, withSuffix } from "@/lib/hosts/host-fields";
import {
  hostKey,
  IMPORT_MAX_CHARS,
  readHostRows,
  type ImportFileError,
  type ImportRow,
} from "@/lib/hosts/import-csv";
import { createAdminClient } from "@/lib/supabase/admin";

const inputSchema = z.object({ text: z.string().max(IMPORT_MAX_CHARS) });

export type ImportFailure = {
  ok: false;
  error: ImportFileError | "failed";
  missing: string[];
};
export type PreviewResult = { ok: true; rows: ImportRow[] } | ImportFailure;
export type ImportedHost = {
  id: string;
  name: Bilingual;
  town: Bilingual;
  phone: string | null;
};
export type ImportDone = {
  ok: true;
  hosts: ImportedHost[];
  skipped: number;
};

const FAILED: ImportFailure = { ok: false, error: "failed", missing: [] };

type HostListRow = { slug: string; name_en: string; town_id: string };

/** Every host there is, 1,000 at a time (the most one request returns). */
async function loadHostList(admin: SupabaseClient): Promise<HostListRow[]> {
  const all: HostListRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("hosts")
      .select("slug, name_en, town_id")
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    all.push(...data);
    if (data.length < 1000) return all;
  }
}

async function check(admin: SupabaseClient, text: string) {
  const [options, hosts] = await Promise.all([
    loadFormOptions(),
    loadHostList(admin),
  ]);
  const choices = (list: { id: string; slug: string; name: Bilingual }[]) =>
    list.map((c) => ({ id: c.id, names: [c.slug, c.name.en, c.name.ar] }));
  const result = readHostRows(text, {
    towns: choices(options.towns),
    categories: choices(options.categories),
    existing: new Set(hosts.map((h) => hostKey(h.name_en, h.town_id))),
  });
  return { result, options, slugs: new Set(hosts.map((h) => h.slug)) };
}

/** Checks the file and returns every row with its problems. Saves nothing. */
export async function previewHosts(input: unknown): Promise<PreviewResult> {
  await requireAdmin();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "tooMany", missing: [] };
  try {
    return (await check(createAdminClient(), parsed.data.text)).result;
  } catch (e) {
    console.error("previewHosts", e);
    return FAILED;
  }
}

/**
 * Checks the file again and adds its good rows as approved hosts: all of them,
 * or none if something goes wrong. Hosts added before are skipped, so sending
 * the same file again doesn't add anyone twice.
 */
export async function importHosts(
  input: unknown,
): Promise<ImportDone | ImportFailure> {
  const viewer = await requireAdmin();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "tooMany", missing: [] };

  const admin = createAdminClient();
  let added: string[] = [];
  try {
    const { result, options, slugs } = await check(admin, parsed.data.text);
    if (!result.ok) return result;

    const good = result.rows
      .filter((r) => r.errors.length === 0)
      .map((r) => {
        const base = slugBase(r.nameEn);
        let slug = base;
        while (slugs.has(slug)) slug = withSuffix(base);
        slugs.add(slug);
        return { ...r, id: randomUUID() as string, slug };
      });
    if (good.length === 0) return { ok: false, error: "noRows", missing: [] };

    const must = ({ error }: { error: { message: string } | null }) => {
      if (error) throw new Error(error.message);
    };
    must(
      await admin.from("hosts").insert(
        good.map((r) => ({
          id: r.id,
          slug: r.slug,
          name_en: r.nameEn,
          name_ar: r.nameAr,
          town_id: r.townId,
          status: "approved",
          is_sample: false,
          created_by: viewer.userId,
        })),
      ),
    );
    added = good.map((r) => r.id);
    must(
      await admin
        .from("host_categories")
        .insert(
          good.flatMap((r) =>
            r.categoryIds.map((id) => ({ host_id: r.id, category_id: id })),
          ),
        ),
    );
    const contacts = good.flatMap((r) =>
      r.phone ? [{ host_id: r.id, phone: r.phone }] : [],
    );
    if (contacts.length > 0)
      must(await admin.from("host_contacts").insert(contacts));

    revalidatePath("/[locale]", "layout");
    const towns = new Map(options.towns.map((t) => [t.id, t.name]));
    return {
      ok: true,
      skipped: result.rows.length - good.length,
      hosts: good.map((r) => ({
        id: r.id,
        name: { en: r.nameEn, ar: r.nameAr },
        town: towns.get(r.townId ?? "") ?? { en: r.town, ar: r.town },
        phone: r.phone,
      })),
    };
  } catch (e) {
    console.error("importHosts", e);
    // Never leave half a list behind.
    if (added.length > 0) {
      const { error } = await admin.from("hosts").delete().in("id", added);
      if (error) console.error("importHosts clean-up", error.message);
    }
    return FAILED;
  }
}
