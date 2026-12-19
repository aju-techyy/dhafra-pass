import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  evaluateRule,
  newlyComplete,
  type ProgressInput,
  type ProgressStamp,
  type RuleProgress,
} from "@/lib/progress/engine";
import { parseRule, type Rule } from "@/lib/progress/rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { dubaiDay } from "@/lib/time/dubai";
import { mapCategory, one } from "./mappers";
import type {
  Bilingual,
  CategoryIcon,
  EarnedAchievement,
  EarnedCollection,
  StampView,
} from "./types";

type Row = Record<string, unknown>;

type CollectionKind = "category_set" | "towns" | "event" | "curated";

type CollectionDef = {
  id: string;
  rule: Rule;
  curatedHostIds: string[];
  kind: CollectionKind;
  startsAt: string | null;
  endsAt: string | null;
  view: EarnedCollection;
};

type AchievementDef = { id: string; rule: Rule; view: EarnedAchievement };

type Definitions = {
  townSlugs: string[];
  collections: CollectionDef[];
  achievements: AchievementDef[];
};

const str = (v: unknown) => (typeof v === "string" ? v : "");
const text = (r: Row, key: string): Bilingual => ({
  en: str(r[`${key}_en`]),
  ar: str(r[`${key}_ar`]),
});

async function loadDefinitions(db: SupabaseClient): Promise<Definitions> {
  const [towns, categories, collections, achievements] = await Promise.all([
    db.from("towns").select("slug").order("sort"),
    db.from("categories").select("slug, name_en, name_ar, icon"),
    db
      .from("collections")
      .select(
        "id, slug, name_en, name_ar, description_en, description_ar, kind, rule, event:events(color_token, starts_at, ends_at), collection_hosts(host_id)",
      )
      .eq("active", true)
      .order("sort"),
    db
      .from("achievements")
      .select(
        "id, slug, name_en, name_ar, description_en, description_ar, icon, rule",
      )
      .eq("active", true)
      .order("sort"),
  ]);
  const error =
    towns.error ?? categories.error ?? collections.error ?? achievements.error;
  if (error) throw new Error(`loadDefinitions: ${error.message}`);

  const icons = new Map<string, CategoryIcon>(
    (categories.data ?? []).flatMap((r) => {
      const c = mapCategory(r);
      return c ? [[c.slug, c.icon] as const] : [];
    }),
  );

  return {
    townSlugs: (towns.data ?? []).map((t) => str(t.slug)),
    collections: (collections.data ?? []).flatMap((r) => {
      const rule = parseRule(r.rule);
      if (!rule) return [];
      const event = one(r.event);
      const category =
        rule.type === "distinct_hosts" ? (rule.category ?? null) : null;
      return [
        {
          id: str(r.id),
          rule,
          curatedHostIds: (
            (r.collection_hosts ?? []) as { host_id: string }[]
          ).map((h) => h.host_id),
          kind: r.kind as CollectionKind,
          startsAt: event ? str(event.starts_at) : null,
          endsAt: event ? str(event.ends_at) : null,
          view: {
            slug: str(r.slug),
            name: text(r, "name"),
            description: text(r, "description"),
            icon: category ? (icons.get(category) ?? null) : null,
            colorToken: category
              ? `cat-${category}`
              : event
                ? str(event.color_token)
                : "ink",
          },
        },
      ];
    }),
    achievements: (achievements.data ?? []).flatMap((r) => {
      const rule = parseRule(r.rule);
      if (!rule) return [];
      return [
        {
          id: str(r.id),
          rule,
          view: {
            slug: str(r.slug),
            name: text(r, "name"),
            description: text(r, "description"),
            icon: str(r.icon),
          },
        },
      ];
    }),
  };
}

// ---------------------------------------------------------------------------
// After a claim: work out and store what was just completed (server only)
// ---------------------------------------------------------------------------

async function loadProgressStamps(
  admin: SupabaseClient,
  visitorId: string,
): Promise<ProgressStamp[]> {
  const { data, error } = await admin
    .from("stamps")
    .select(
      "host_id, event:events(slug), host:hosts(is_young, town:towns(slug), host_categories(category:categories(slug)))",
    )
    .eq("visitor_id", visitorId);
  if (error) throw new Error(`loadProgressStamps: ${error.message}`);
  return (data ?? []).flatMap((r) => {
    const host = one(r.host);
    if (!host) return [];
    return [
      {
        hostId: str(r.host_id),
        townSlug: str(one(host.town)?.slug),
        categorySlugs: ((host.host_categories ?? []) as Row[])
          .map((l) => str(one(l.category)?.slug))
          .filter(Boolean),
        isYoung: host.is_young === true,
        eventSlug: str(one(r.event)?.slug) || null,
      },
    ];
  });
}

/** How many different stories this visitor has heard or read. */
async function countListens(
  db: SupabaseClient,
  visitorId: string,
): Promise<number> {
  const { count, error } = await db
    .from("story_listens")
    .select("story_id", { count: "exact", head: true })
    .eq("visitor_id", visitorId);
  if (error) throw new Error(`countListens: ${error.message}`);
  return count ?? 0;
}

export type EarnedNow = {
  collections: EarnedCollection[];
  achievements: EarnedAchievement[];
};

/**
 * Evaluates every rule for this visitor and stores new completions. Returns only
 * the rows this call inserted, so two claims at once never announce the same one.
 */
export async function recordProgress(
  admin: SupabaseClient,
  visitorId: string,
): Promise<EarnedNow> {
  const [defs, stamps, storiesHeard, hadCollections, hadAchievements] =
    await Promise.all([
      loadDefinitions(admin),
      loadProgressStamps(admin, visitorId),
      countListens(admin, visitorId),
      admin
        .from("visitor_collections")
        .select("collection_id")
        .eq("visitor_id", visitorId),
      admin
        .from("visitor_achievements")
        .select("achievement_id")
        .eq("visitor_id", visitorId),
    ]);
  const readError = hadCollections.error ?? hadAchievements.error;
  if (readError) throw new Error(`recordProgress: ${readError.message}`);

  const input: ProgressInput = { stamps, storiesHeard };
  const collections = newlyComplete(
    defs.collections,
    (hadCollections.data ?? []).map((r) => str(r.collection_id)),
    input,
    defs.townSlugs,
  );
  const achievements = newlyComplete(
    defs.achievements,
    (hadAchievements.data ?? []).map((r) => str(r.achievement_id)),
    input,
    defs.townSlugs,
  );

  const [savedCollections, savedAchievements] = await Promise.all([
    collections.length === 0
      ? null
      : admin
          .from("visitor_collections")
          .upsert(
            collections.map((c) => ({
              visitor_id: visitorId,
              collection_id: c.id,
            })),
            {
              onConflict: "visitor_id,collection_id",
              ignoreDuplicates: true,
            },
          )
          .select("collection_id"),
    achievements.length === 0
      ? null
      : admin
          .from("visitor_achievements")
          .upsert(
            achievements.map((a) => ({
              visitor_id: visitorId,
              achievement_id: a.id,
            })),
            {
              onConflict: "visitor_id,achievement_id",
              ignoreDuplicates: true,
            },
          )
          .select("achievement_id"),
  ]);
  const writeError = savedCollections?.error ?? savedAchievements?.error;
  if (writeError) throw new Error(`recordProgress: ${writeError.message}`);

  const newCollections = new Set(
    (savedCollections?.data ?? []).map((r) => str(r.collection_id)),
  );
  const newAchievements = new Set(
    (savedAchievements?.data ?? []).map((r) => str(r.achievement_id)),
  );
  return {
    collections: collections
      .filter((c) => newCollections.has(c.id))
      .map((c) => c.view),
    achievements: achievements
      .filter((a) => newAchievements.has(a.id))
      .map((a) => a.view),
  };
}

// ---------------------------------------------------------------------------
// For the pages: progress on everything, for the signed-in visitor
// ---------------------------------------------------------------------------

type EventDates = { state: "upcoming" | "open" | "ended"; day: string };

function eventDates(c: CollectionDef, now: number): EventDates | null {
  if (!c.startsAt || !c.endsAt) return null;
  const starts = Date.parse(c.startsAt);
  if (now < starts) return { state: "upcoming", day: dubaiDay(starts) };
  const ends = Date.parse(c.endsAt); // exclusive
  return { state: now < ends ? "open" : "ended", day: dubaiDay(ends - 1) };
}

export type CollectionProgress = EarnedCollection &
  RuleProgress & {
    kind: CollectionKind;
    completedAt: string | null;
    /** Event editions: when it starts, until when it runs, or when it ended. */
    eventDates: EventDates | null;
  };

export type AchievementProgress = EarnedAchievement &
  RuleProgress & { earnedAt: string | null };

export type MyProgress = {
  totalTowns: number;
  collections: CollectionProgress[];
  achievements: AchievementProgress[];
};

/**
 * Progress for the pages. If it can't be loaded the passport still opens,
 * just without these sections.
 */
export async function getMyProgress(
  userId: string,
  stamps: StampView[],
): Promise<MyProgress> {
  try {
    const supabase = await createClient();
    const [defs, storiesHeard, mineCollections, mineAchievements] =
      await Promise.all([
        loadDefinitions(supabase),
        countListens(supabase, userId),
        supabase
          .from("visitor_collections")
          .select("collection_id, completed_at")
          .eq("visitor_id", userId),
        supabase
          .from("visitor_achievements")
          .select("achievement_id, earned_at")
          .eq("visitor_id", userId),
      ]);
    const error = mineCollections.error ?? mineAchievements.error;
    if (error) throw new Error(error.message);

    const completedAt = new Map(
      (mineCollections.data ?? []).map((r) => [
        str(r.collection_id),
        str(r.completed_at),
      ]),
    );
    const earnedAt = new Map(
      (mineAchievements.data ?? []).map((r) => [
        str(r.achievement_id),
        str(r.earned_at),
      ]),
    );
    const input: ProgressInput = {
      stamps: stamps.map((s) => ({
        hostId: s.host.id,
        townSlug: s.host.town.slug,
        categorySlugs: s.host.categories.map((c) => c.slug),
        isYoung: s.host.isYoung,
        eventSlug: s.event?.slug ?? null,
      })),
      storiesHeard,
    };
    // Once earned, always earned (even if a rule changes later).
    const settle = (p: RuleProgress, date: string | null): RuleProgress =>
      date ? { current: p.target, target: p.target, done: true } : p;

    return {
      totalTowns: defs.townSlugs.length,
      collections: defs.collections.map((c) => {
        const date = completedAt.get(c.id) ?? null;
        const progress = evaluateRule(c.rule, input, {
          townSlugs: defs.townSlugs,
          curatedHostIds: c.curatedHostIds,
        });
        return {
          ...c.view,
          ...settle(progress, date),
          kind: c.kind,
          completedAt: date,
          eventDates: eventDates(c, Date.now()),
        };
      }),
      achievements: defs.achievements.map((a) => {
        const date = earnedAt.get(a.id) ?? null;
        const progress = evaluateRule(a.rule, input, {
          townSlugs: defs.townSlugs,
        });
        return { ...a.view, ...settle(progress, date), earnedAt: date };
      }),
    };
  } catch (e) {
    console.error("getMyProgress", e);
    return { totalTowns: 0, collections: [], achievements: [] };
  }
}

/** Recomputes completions after passports are joined. Never throws. */
export async function refreshProgress(visitorId: string): Promise<void> {
  try {
    await recordProgress(createAdminClient(), visitorId);
  } catch (e) {
    console.error("refreshProgress", e);
  }
}
