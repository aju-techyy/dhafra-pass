import { describe, expect, it } from "vitest";
import {
  evaluateRule,
  newlyComplete,
  type ProgressInput,
  type ProgressStamp,
} from "./engine";
import { parseRule, type Rule } from "./rules";

const TOWNS = [
  "liwa",
  "madinat-zayed",
  "ghayathi",
  "ruwais",
  "mirfa",
  "sila",
  "delma",
];

function stamp(
  hostId: string,
  overrides: Partial<ProgressStamp> = {},
): ProgressStamp {
  return {
    hostId,
    townSlug: "liwa",
    categorySlugs: ["crafts"],
    isYoung: false,
    eventSlug: null,
    ...overrides,
  };
}

function input(
  stamps: ProgressStamp[],
  extra: Partial<ProgressInput> = {},
): ProgressInput {
  return { stamps, storiesHeard: 0, confirmedPurchases: 0, ...extra };
}

const check = (rule: Rule, data: ProgressInput, curatedHostIds?: string[]) =>
  evaluateRule(rule, data, { townSlugs: TOWNS, curatedHostIds });

describe("evaluateRule", () => {
  it("distinct_hosts counts people, not repeat visits", () => {
    const data = input([stamp("a"), stamp("a"), stamp("b")]);
    expect(check({ type: "distinct_hosts", min: 3 }, data)).toEqual({
      current: 2,
      target: 3,
      done: false,
    });
  });

  it("distinct_hosts can be limited to a category", () => {
    const data = input([
      stamp("a"),
      stamp("b", { categorySlugs: ["table"] }),
      stamp("c", { categorySlugs: ["table", "crafts"] }),
    ]);
    expect(
      check({ type: "distinct_hosts", min: 2, category: "crafts" }, data),
    ).toEqual({ current: 2, target: 2, done: true });
  });

  it("never reports more than the target", () => {
    const data = input(["a", "b", "c", "d"].map((h) => stamp(h)));
    expect(check({ type: "distinct_hosts", min: 2 }, data).current).toBe(2);
  });

  it("all_towns needs one person in every town", () => {
    const six = TOWNS.slice(0, 6).map((t, i) =>
      stamp(`h${i}`, { townSlug: t }),
    );
    expect(check({ type: "all_towns" }, input(six))).toEqual({
      current: 6,
      target: 7,
      done: false,
    });
    const seven = [...six, stamp("h6", { townSlug: TOWNS[6] })];
    expect(check({ type: "all_towns" }, input(seven)).done).toBe(true);
  });

  it("all_towns is never complete when no towns are known", () => {
    expect(
      evaluateRule({ type: "all_towns" }, input([]), { townSlugs: [] }).done,
    ).toBe(false);
  });

  it("distinct_towns", () => {
    const data = input([
      stamp("a"),
      stamp("b"),
      stamp("c", { townSlug: "sila" }),
    ]);
    expect(check({ type: "distinct_towns", min: 2 }, data).done).toBe(true);
    expect(check({ type: "distinct_towns", min: 3 }, data).done).toBe(false);
  });

  it("event_stamps accepts one event or several stages", () => {
    const data = input([
      stamp("a", { eventSlug: "mz" }),
      stamp("b", { eventSlug: "finale" }),
      stamp("c", { eventSlug: "liwa" }),
      stamp("d"),
    ]);
    expect(
      check({ type: "event_stamps", event: "liwa", min: 2 }, data),
    ).toEqual({ current: 1, target: 2, done: false });
    expect(
      check({ type: "event_stamps", event: ["mz", "finale"], min: 2 }, data)
        .done,
    ).toBe(true);
  });

  it("curated counts only the chosen hosts", () => {
    const data = input([stamp("a"), stamp("b"), stamp("z")]);
    expect(check({ type: "curated", min: 2 }, data, ["a", "b", "c"]).done).toBe(
      true,
    );
    expect(check({ type: "curated", min: 2 }, data, ["a"]).current).toBe(1);
    expect(check({ type: "curated", min: 1 }, data).done).toBe(false);
  });

  it("events_attended counts different events", () => {
    const data = input([
      stamp("a", { eventSlug: "x" }),
      stamp("b", { eventSlug: "x" }),
      stamp("c"),
    ]);
    expect(check({ type: "events_attended", min: 2 }, data).current).toBe(1);
  });

  it("young_hosts and category_count", () => {
    const data = input([
      stamp("a", { isYoung: true }),
      stamp("a", { isYoung: true }),
      stamp("b", { categorySlugs: ["coast", "stories"] }),
    ]);
    expect(check({ type: "young_hosts", min: 1 }, data).done).toBe(true);
    expect(check({ type: "young_hosts", min: 2 }, data).done).toBe(false);
    expect(check({ type: "category_count", min: 3 }, data).done).toBe(true);
  });

  it("stories_heard and confirmed_purchases", () => {
    const data = input([], { storiesHeard: 5, confirmedPurchases: 0 });
    expect(check({ type: "stories_heard", min: 5 }, data).done).toBe(true);
    expect(check({ type: "confirmed_purchases", min: 1 }, data).done).toBe(
      false,
    );
  });
});

describe("newlyComplete", () => {
  const items = [
    { id: "first", rule: { type: "distinct_hosts", min: 1 } as Rule },
    { id: "two", rule: { type: "distinct_hosts", min: 2 } as Rule },
    { id: "five", rule: { type: "distinct_hosts", min: 5 } as Rule },
  ];

  it("returns only what is complete and not already earned", () => {
    const data = input([stamp("a"), stamp("b")]);
    expect(newlyComplete(items, ["first"], data, TOWNS)).toEqual([items[1]]);
    expect(newlyComplete(items, ["first", "two"], data, TOWNS)).toEqual([]);
  });
});

describe("parseRule", () => {
  it("accepts valid rules", () => {
    expect(parseRule({ type: "all_towns" })).toEqual({ type: "all_towns" });
    expect(
      parseRule({ type: "distinct_hosts", min: 5, category: "crafts" }),
    ).not.toBeNull();
  });

  it.each([
    ["unknown type", { type: "magic", min: 1 }],
    ["missing min", { type: "young_hosts" }],
    ["zero min", { type: "young_hosts", min: 0 }],
    ["not an object", "all_towns"],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(parseRule(value)).toBeNull();
  });
});
