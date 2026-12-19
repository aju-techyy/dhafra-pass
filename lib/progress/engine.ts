/**
 * Progress engine (BUILD_SPEC §5). Pure: given what a visitor has done, says how
 * far along every collection and achievement is. No database, no clock.
 */
import type { Rule } from "./rules";

export type ProgressStamp = {
  hostId: string;
  townSlug: string;
  categorySlugs: string[];
  isYoung: boolean;
  eventSlug: string | null;
};

export type ProgressInput = {
  stamps: ProgressStamp[];
  storiesHeard: number;
  confirmedPurchases: number;
};

export type RuleContext = {
  /** Every town there is (for "all towns"). */
  townSlugs: string[];
  /** Hosts in this collection (curated collections only). */
  curatedHostIds?: string[];
};

export type RuleProgress = {
  /** Never more than target, so it can be shown as "3 of 5". */
  current: number;
  target: number;
  done: boolean;
};

function distinct<T>(values: T[]): number {
  return new Set(values).size;
}

function measure(
  rule: Rule,
  { stamps, storiesHeard, confirmedPurchases }: ProgressInput,
  context: RuleContext,
): { count: number; target: number } {
  switch (rule.type) {
    case "distinct_hosts": {
      const { category } = rule;
      const matching = category
        ? stamps.filter((s) => s.categorySlugs.includes(category))
        : stamps;
      return {
        count: distinct(matching.map((s) => s.hostId)),
        target: rule.min,
      };
    }
    case "all_towns": {
      const towns = new Set(context.townSlugs);
      return {
        count: distinct(
          stamps.map((s) => s.townSlug).filter((t) => towns.has(t)),
        ),
        target: towns.size,
      };
    }
    case "distinct_towns":
      return {
        count: distinct(stamps.map((s) => s.townSlug)),
        target: rule.min,
      };
    case "event_stamps": {
      const events = Array.isArray(rule.event) ? rule.event : [rule.event];
      return {
        count: stamps.filter(
          (s) => s.eventSlug !== null && events.includes(s.eventSlug),
        ).length,
        target: rule.min,
      };
    }
    case "curated": {
      const hosts = new Set(context.curatedHostIds ?? []);
      return {
        count: distinct(
          stamps.map((s) => s.hostId).filter((id) => hosts.has(id)),
        ),
        target: rule.min,
      };
    }
    case "stories_heard":
      return { count: storiesHeard, target: rule.min };
    case "confirmed_purchases":
      return { count: confirmedPurchases, target: rule.min };
    case "events_attended":
      return {
        count: distinct(stamps.map((s) => s.eventSlug).filter(Boolean)),
        target: rule.min,
      };
    case "young_hosts":
      return {
        count: distinct(stamps.filter((s) => s.isYoung).map((s) => s.hostId)),
        target: rule.min,
      };
    case "category_count":
      return {
        count: distinct(stamps.flatMap((s) => s.categorySlugs)),
        target: rule.min,
      };
  }
}

export function evaluateRule(
  rule: Rule,
  input: ProgressInput,
  context: RuleContext,
): RuleProgress {
  const { count, target } = measure(rule, input, context);
  return {
    current: Math.min(count, target),
    target,
    // A target of 0 (no towns loaded) must never count as complete.
    done: target > 0 && count >= target,
  };
}

export type ProgressItem = {
  id: string;
  rule: Rule;
  curatedHostIds?: string[];
};

/** Items whose rule is met but that the visitor hasn't been given yet. */
export function newlyComplete<T extends ProgressItem>(
  items: T[],
  alreadyEarnedIds: Iterable<string>,
  input: ProgressInput,
  townSlugs: string[],
): T[] {
  const earned = new Set(alreadyEarnedIds);
  return items.filter(
    (item) =>
      !earned.has(item.id) &&
      evaluateRule(item.rule, input, {
        townSlugs,
        curatedHostIds: item.curatedHostIds,
      }).done,
  );
}
