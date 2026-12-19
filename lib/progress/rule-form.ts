import { parseRule, type Rule } from "./rules";

// Collections and achievements are edited as forms, never as raw rules. This
// turns the form's fields into a rule and back.

export const COLLECTION_KINDS = [
  "category_set",
  "towns",
  "event",
  "curated",
] as const;
export type CollectionKind = (typeof COLLECTION_KINDS)[number];

const KIND_TYPE: Record<CollectionKind, Rule["type"]> = {
  category_set: "distinct_hosts",
  towns: "all_towns",
  event: "event_stamps",
  curated: "curated",
};
export const typeOfKind = (kind: CollectionKind) => KIND_TYPE[kind];

/** "curated" needs a list of hosts, which only collections have. */
export const ACHIEVEMENT_TYPES = [
  "distinct_hosts",
  "young_hosts",
  "distinct_towns",
  "all_towns",
  "category_count",
  "events_attended",
  "event_stamps",
  "stories_heard",
] as const satisfies readonly Rule["type"][];

/** Which fields a rule needs. */
export const needsMin = (type: string) => type !== "all_towns";
export const needsCategory = (type: string) => type === "distinct_hosts";
export const needsEvents = (type: string) => type === "event_stamps";

/** Highest number that can be reached: there are 7 towns and 6 categories. */
export function highestMin(type: string): number {
  if (type === "distinct_towns") return 7;
  if (type === "category_count") return 6;
  return 100;
}

export type RuleFields = {
  type: string;
  min: string;
  category: string;
  events: string[];
};

export type RuleResult =
  { ok: true; rule: Rule } | { ok: false; error: "min" | "events" | "failed" };

export function buildRule(f: RuleFields): RuleResult {
  let min: number | undefined;
  if (needsMin(f.type)) {
    min = /^\d{1,3}$/.test(f.min.trim()) ? Number(f.min) : 0;
    if (min < 1 || min > highestMin(f.type)) return { ok: false, error: "min" };
  }
  const events = [...new Set(f.events)];
  if (needsEvents(f.type) && events.length === 0)
    return { ok: false, error: "events" };
  const rule = parseRule({
    type: f.type,
    ...(min !== undefined && { min }),
    ...(needsCategory(f.type) && f.category && { category: f.category }),
    ...(needsEvents(f.type) && {
      event: events.length === 1 ? events[0] : events,
    }),
  });
  return rule ? { ok: true, rule } : { ok: false, error: "failed" };
}

export function ruleFields(rule: Rule | null, fallback: string): RuleFields {
  const events = rule?.type === "event_stamps" ? rule.event : [];
  return {
    type: rule?.type ?? fallback,
    min: rule && "min" in rule ? String(rule.min) : "3",
    category: rule?.type === "distinct_hosts" ? (rule.category ?? "") : "",
    events: Array.isArray(events) ? events : [events],
  };
}
