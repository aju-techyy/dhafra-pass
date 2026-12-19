import "server-only";

import { requireHost, requireManagedHost } from "@/lib/auth/require-host";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { dubaiDay } from "@/lib/time/dubai";
import { photoUrl } from "./hosts";
import { one } from "./mappers";
import { loadReviewStories } from "./review-stories";
import type { Bilingual, OfferingKind, ReviewStory } from "./types";

// What a host phone can read. Every function checks the caller first
// (host-access.test.ts). Names and recordings need the secret key; the rest is
// read as the signed-in user, so row-level security applies as well.

export type ManagedHost = {
  id: string;
  shortId: string;
  slug: string;
  name: Bilingual;
  status: "pending" | "approved" | "suspended";
  isSample: boolean;
};

/** Hosts this phone manages. */
export async function getManagedHosts(): Promise<ManagedHost[]> {
  const viewer = await requireHost();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("host_managers")
    .select(
      "created_at, host:hosts(id, short_id, slug, name_en, name_ar, status, is_sample)",
    )
    .eq("user_id", viewer.userId)
    .order("created_at");
  if (error) throw new Error(`getManagedHosts: ${error.message}`);
  return (data ?? [])
    .map((r) => one(r.host))
    .filter((h): h is Record<string, unknown> => h !== null)
    .map((h) => ({
      id: String(h.id),
      shortId: String(h.short_id),
      slug: String(h.slug),
      name: { en: String(h.name_en), ar: String(h.name_ar) },
      status: (h.status as ManagedHost["status"]) ?? "pending",
      isSample: h.is_sample === true,
    }));
}

/**
 * The key this phone makes its stamp codes with. Read as the signed-in user, so
 * row-level security checks again that they manage this host.
 */
export async function getStampSecret(hostId: string): Promise<string | null> {
  const { host } = await requireManagedHost(hostId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("host_secrets")
    .select("secret")
    .eq("host_id", host.id)
    .maybeSingle();
  if (error) throw new Error(`getStampSecret: ${error.message}`);
  return typeof data?.secret === "string" ? data.secret : null;
}

/** Visitors stamped today (Asia/Dubai). */
export async function visitorsToday(hostId: string): Promise<number> {
  const { host } = await requireManagedHost(hostId);
  const supabase = await createClient();
  const { count } = await supabase
    .from("stamps")
    .select("id", { count: "exact", head: true })
    .eq("host_id", host.id)
    .eq("stamp_day", dubaiDay(Date.now()));
  return count ?? 0;
}

export type VisitorDay = {
  day: string;
  isToday: boolean;
  names: (string | null)[];
};

const VISITORS_SHOWN = 300;

/** Who collected this host's stamp, by day, newest first. Display names only. */
export async function listVisitors(hostId: string): Promise<VisitorDay[]> {
  const { host } = await requireManagedHost(hostId);
  const { data, error } = await createAdminClient()
    .from("stamps")
    .select("stamp_day, visitor:profiles(display_name)")
    .eq("host_id", host.id)
    .order("stamp_day", { ascending: false })
    .order("claimed_at", { ascending: false })
    .limit(VISITORS_SHOWN);
  if (error) throw new Error(`listVisitors: ${error.message}`);
  const days = new Map<string, (string | null)[]>();
  for (const r of data ?? []) {
    const day = String(r.stamp_day);
    const name = one(r.visitor)?.display_name;
    const names = days.get(day) ?? [];
    names.push(typeof name === "string" ? name : null);
    days.set(day, names);
  }
  const today = dubaiDay(Date.now());
  return [...days].map(([day, names]) => ({
    day,
    isToday: day === today,
    names,
  }));
}

export type EditableProfile = {
  bioEn: string;
  bioAr: string;
  photoUrl: string | null;
  categoryIds: string[];
};

export async function getEditableProfile(
  hostId: string,
): Promise<EditableProfile | null> {
  const { host } = await requireManagedHost(hostId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hosts")
    .select("bio_en, bio_ar, photo_path, host_categories(category_id)")
    .eq("id", host.id)
    .maybeSingle();
  if (error) throw new Error(`getEditableProfile: ${error.message}`);
  if (!data) return null;
  return {
    bioEn: data.bio_en ?? "",
    bioAr: data.bio_ar ?? "",
    photoUrl: photoUrl(data.photo_path),
    categoryIds: (
      (data.host_categories ?? []) as { category_id: string }[]
    ).map((c) => c.category_id),
  };
}

export type EditableOffering = {
  id: string;
  kind: OfferingKind;
  title: Bilingual;
  description: Bilingual;
  priceAed: number | null;
  active: boolean;
};

/** All offerings, hidden ones included. */
export async function listOfferings(
  hostId: string,
): Promise<EditableOffering[]> {
  const { host } = await requireManagedHost(hostId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("offerings")
    .select(
      "id, kind, title_en, title_ar, description_en, description_ar, price_aed, active",
    )
    .eq("host_id", host.id)
    .order("active", { ascending: false })
    .order("created_at");
  if (error) throw new Error(`listOfferings: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    kind: r.kind as OfferingKind,
    title: { en: r.title_en, ar: r.title_ar },
    description: { en: r.description_en ?? "", ar: r.description_ar ?? "" },
    priceAed: r.price_aed === null ? null : Number(r.price_aed),
    active: r.active === true,
  }));
}

export type EditableReward = {
  id: string;
  title: Bilingual;
  stampsRequired: number;
  active: boolean;
};

/** All rewards, hidden ones included. */
export async function listRewards(hostId: string): Promise<EditableReward[]> {
  const { host } = await requireManagedHost(hostId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rewards")
    .select("id, title_en, title_ar, stamps_required, active")
    .eq("host_id", host.id)
    .order("active", { ascending: false })
    .order("stamps_required");
  if (error) throw new Error(`listRewards: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    title: { en: r.title_en, ar: r.title_ar },
    stampsRequired: r.stamps_required,
    active: r.active === true,
  }));
}

/** The host's own stories with their review status, newest first. */
export async function listOwnStories(hostId: string): Promise<ReviewStory[]> {
  const { host } = await requireManagedHost(hostId);
  return loadReviewStories(createAdminClient(), host.id);
}
