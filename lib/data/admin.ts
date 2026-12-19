import "server-only";

import { requireAdmin } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { dubaiDay } from "@/lib/time/dubai";
import {
  mapCategory,
  mapHostSummary,
  mapTown,
  HOST_SUMMARY_SELECT,
} from "./mappers";
import type { CategoryView, HostSummary, TownView } from "./types";

// These read with the secret key, so each one checks role = admin first.

export async function getOverview() {
  await requireAdmin();
  const admin = createAdminClient();
  const today = dubaiDay(Date.now());
  const head = { count: "exact" as const, head: true };
  const [approved, pending, visitors, stampsToday, stampsTotal] =
    await Promise.all([
      admin.from("hosts").select("id", head).eq("status", "approved"),
      admin.from("hosts").select("id", head).eq("status", "pending"),
      admin.from("profiles").select("id", head).eq("role", "visitor"),
      admin.from("stamps").select("id", head).eq("stamp_day", today),
      admin.from("stamps").select("id", head),
    ]);
  return {
    approvedHosts: approved.count ?? 0,
    pendingHosts: pending.count ?? 0,
    visitors: visitors.count ?? 0,
    stampsToday: stampsToday.count ?? 0,
    stampsTotal: stampsTotal.count ?? 0,
  };
}

export type AdminHostRow = HostSummary & {
  status: "pending" | "approved" | "suspended";
};

export async function listHosts(): Promise<AdminHostRow[]> {
  await requireAdmin();
  const { data, error } = await createAdminClient()
    .from("hosts")
    .select(`${HOST_SUMMARY_SELECT}, status, created_at`)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`listHosts: ${error.message}`);
  return (data ?? [])
    .map((r) => {
      const h = mapHostSummary(r);
      return h ? { ...h, status: r.status as AdminHostRow["status"] } : null;
    })
    .filter((h): h is AdminHostRow => h !== null);
}

export type HostFormData = {
  id: string;
  nameEn: string;
  nameAr: string;
  bioEn: string;
  bioAr: string;
  townId: string;
  categoryIds: string[];
  isYoung: boolean;
  approved: boolean;
};

export async function getHostForEdit(id: string): Promise<HostFormData | null> {
  await requireAdmin();
  const { data } = await createAdminClient()
    .from("hosts")
    .select(
      "id, name_en, name_ar, bio_en, bio_ar, town_id, is_young, status, host_categories(category_id)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    nameEn: data.name_en,
    nameAr: data.name_ar,
    bioEn: data.bio_en ?? "",
    bioAr: data.bio_ar ?? "",
    townId: data.town_id,
    categoryIds: (data.host_categories ?? []).map(
      (c: { category_id: string }) => c.category_id,
    ),
    isYoung: data.is_young,
    approved: data.status === "approved",
  };
}

export async function getFormOptions(): Promise<{
  towns: (TownView & { id: string })[];
  categories: (CategoryView & { id: string })[];
}> {
  await requireAdmin();
  const admin = createAdminClient();
  const [towns, categories] = await Promise.all([
    admin
      .from("towns")
      .select("id, slug, name_en, name_ar, sort")
      .order("sort"),
    admin
      .from("categories")
      .select("id, slug, name_en, name_ar, icon, sort")
      .order("sort"),
  ]);
  return {
    towns: (towns.data ?? []).map((r) => ({
      id: r.id,
      ...(mapTown(r) as TownView),
    })),
    categories: (categories.data ?? []).map((r) => ({
      id: r.id,
      ...(mapCategory(r) as CategoryView),
    })),
  };
}
