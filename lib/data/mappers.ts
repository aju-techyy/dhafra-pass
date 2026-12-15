// Maps raw PostgREST rows (untyped, no generated DB types) into view models.
// Every field is read defensively; malformed rows become null and are skipped.
import type {
  CategoryIcon,
  CategoryView,
  EventView,
  HostSummary,
  StampView,
  TownView,
} from "./types";

type Row = Record<string, unknown>;

const ICONS: CategoryIcon[] = [
  "sadu",
  "palm",
  "dallah",
  "dune",
  "falcon",
  "dhow",
];

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/** PostgREST returns a to-one embed as an object, sometimes as a 1-item array. */
export function one(v: unknown): Row | null {
  if (Array.isArray(v)) return (v[0] as Row) ?? null;
  return v && typeof v === "object" ? (v as Row) : null;
}

export function mapTown(v: unknown): TownView | null {
  const r = one(v);
  if (!r) return null;
  return {
    slug: str(r.slug),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
  };
}

export function mapCategory(v: unknown): CategoryView | null {
  const r = one(v);
  if (!r) return null;
  const icon = ICONS.includes(r.icon as CategoryIcon)
    ? (r.icon as CategoryIcon)
    : "sadu";
  return {
    slug: str(r.slug),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    icon,
  };
}

export function mapEvent(v: unknown): EventView | null {
  const r = one(v);
  if (!r) return null;
  return {
    slug: str(r.slug),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    colorToken: str(r.color_token) || "event-default",
  };
}

/** Columns to select for a HostSummary (embed under any alias). */
export const HOST_SUMMARY_SELECT =
  "id, slug, name_en, name_ar, is_sample, is_young, town:towns(slug, name_en, name_ar), host_categories(category:categories(slug, name_en, name_ar, icon, sort))";

export function mapHostSummary(v: unknown): HostSummary | null {
  const r = one(v);
  if (!r) return null;
  const town = mapTown(r.town);
  if (!town) return null;
  const links = Array.isArray(r.host_categories)
    ? (r.host_categories as Row[])
    : [];
  const categories = links
    .map((l) => ({
      cat: mapCategory(l.category),
      sort: Number(one(l.category)?.sort ?? 0),
    }))
    .filter((x): x is { cat: CategoryView; sort: number } => x.cat !== null)
    .sort((a, b) => a.sort - b.sort)
    .map((x) => x.cat);
  return {
    id: str(r.id),
    slug: str(r.slug),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    isSample: r.is_sample === true,
    isYoung: r.is_young === true,
    town,
    categories,
  };
}

export const STAMP_VIEW_SELECT = `id, stamp_day, verification, claimed_at, host:hosts(${HOST_SUMMARY_SELECT}), event:events(slug, name_en, name_ar, color_token)`;

export function mapStampView(v: unknown): StampView | null {
  const r = one(v);
  if (!r) return null;
  const host = mapHostSummary(r.host);
  if (!host) return null;
  return {
    id: str(r.id),
    stampDay: str(r.stamp_day),
    verification: r.verification === "offline" ? "offline" : "online",
    host,
    event: mapEvent(r.event),
  };
}
