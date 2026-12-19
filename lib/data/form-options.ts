import "server-only";

import { createClient } from "@/lib/supabase/server";
import { mapCategory, mapTown } from "./mappers";
import type { CategoryView, TownView } from "./types";

export type FormOptions = {
  towns: (TownView & { id: string })[];
  categories: (CategoryView & { id: string })[];
};

/** Towns and categories for the host forms (public reference data). */
export async function loadFormOptions(): Promise<FormOptions> {
  const supabase = await createClient();
  const [towns, categories] = await Promise.all([
    supabase.from("towns").select("id, slug, name_en, name_ar").order("sort"),
    supabase
      .from("categories")
      .select("id, slug, name_en, name_ar, icon")
      .order("sort"),
  ]);
  const error = towns.error ?? categories.error;
  if (error) throw new Error(`loadFormOptions: ${error.message}`);
  return {
    towns: (towns.data ?? []).flatMap((r) => {
      const town = mapTown(r);
      return town ? [{ id: String(r.id), ...town }] : [];
    }),
    categories: (categories.data ?? []).flatMap((r) => {
      const category = mapCategory(r);
      return category ? [{ id: String(r.id), ...category }] : [];
    }),
  };
}
