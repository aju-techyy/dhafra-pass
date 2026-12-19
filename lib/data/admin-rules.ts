import "server-only";

import { requireAdmin } from "@/lib/auth/require-admin";
import { EVENT_COLORS, type EventColor } from "@/lib/events/event-form";
import type { CollectionKind } from "@/lib/progress/rule-form";
import { parseRule, type Rule } from "@/lib/progress/rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { dubaiDay } from "@/lib/time/dubai";
import type { Bilingual } from "./types";

// Events, collections and achievements for the organiser forms, hidden ones
// included. These read with the secret key, so each checks role = admin first.

type Row = Record<string, unknown>;
const text = (r: Row, key: string): Bilingual => ({
  en: String(r[`${key}_en`] ?? ""),
  ar: String(r[`${key}_ar`] ?? ""),
});

export type AdminEvent = {
  id: string;
  slug: string;
  name: Bilingual;
  /** First and last day, YYYY-MM-DD in Al Dhafra. */
  firstDay: string;
  lastDay: string;
  townId: string;
  color: EventColor;
  isSample: boolean;
};

export async function listEvents(): Promise<AdminEvent[]> {
  await requireAdmin();
  const { data, error } = await createAdminClient()
    .from("events")
    .select(
      "id, slug, name_en, name_ar, starts_at, ends_at, town_id, color_token, is_sample",
    )
    .order("starts_at", { ascending: false });
  if (error) throw new Error(`listEvents: ${error.message}`);
  return data.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: text(r, "name"),
    firstDay: dubaiDay(Date.parse(r.starts_at)),
    lastDay: dubaiDay(Date.parse(r.ends_at) - 1), // the end itself is excluded
    townId: r.town_id ?? "",
    color: EVENT_COLORS.find((c) => c === r.color_token) ?? "event-default",
    isSample: r.is_sample === true,
  }));
}

export type AdminCollection = {
  id: string;
  name: Bilingual;
  description: Bilingual;
  kind: CollectionKind;
  rule: Rule | null;
  hostIds: string[];
  active: boolean;
};

export async function listCollections(): Promise<AdminCollection[]> {
  await requireAdmin();
  const { data, error } = await createAdminClient()
    .from("collections")
    .select(
      "id, name_en, name_ar, description_en, description_ar, kind, rule, active, collection_hosts(host_id)",
    )
    .order("sort")
    .order("created_at");
  if (error) throw new Error(`listCollections: ${error.message}`);
  return data.map((r) => ({
    id: r.id,
    name: text(r, "name"),
    description: text(r, "description"),
    kind: r.kind as CollectionKind,
    rule: parseRule(r.rule),
    hostIds: r.collection_hosts.map((h) => String(h.host_id)),
    active: r.active === true,
  }));
}

export type AdminAchievement = {
  id: string;
  name: Bilingual;
  description: Bilingual;
  icon: string;
  rule: Rule | null;
  active: boolean;
};

export async function listAchievements(): Promise<AdminAchievement[]> {
  await requireAdmin();
  const { data, error } = await createAdminClient()
    .from("achievements")
    .select(
      "id, name_en, name_ar, description_en, description_ar, icon, rule, active",
    )
    .order("sort")
    .order("created_at");
  if (error) throw new Error(`listAchievements: ${error.message}`);
  return data.map((r) => ({
    id: r.id,
    name: text(r, "name"),
    description: text(r, "description"),
    icon: r.icon,
    rule: parseRule(r.rule),
    active: r.active === true,
  }));
}
