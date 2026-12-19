import { describe, expect, it } from "vitest";
import { buildRule, ruleFields, type RuleFields } from "./rule-form";
import type { Rule } from "./rules";

const fields = (change: Partial<RuleFields>): RuleFields => ({
  type: "distinct_hosts",
  min: "3",
  category: "",
  events: [],
  ...change,
});

describe("buildRule", () => {
  it("only keeps what the rule needs", () => {
    expect(
      buildRule(
        fields({ type: "all_towns", category: "crafts", events: ["x"] }),
      ),
    ).toEqual({ ok: true, rule: { type: "all_towns" } });
    expect(buildRule(fields({ category: "crafts", events: ["x"] }))).toEqual({
      ok: true,
      rule: { type: "distinct_hosts", min: 3, category: "crafts" },
    });
  });

  it.each<[Partial<RuleFields>, string]>([
    [{ min: "" }, "min"],
    [{ min: "0" }, "min"],
    [{ min: "2.5" }, "min"],
    [{ min: "-1" }, "min"],
    [{ type: "distinct_towns", min: "8" }, "min"],
    [{ type: "category_count", min: "7" }, "min"],
    [{ type: "event_stamps" }, "events"],
    [{ type: "points" }, "failed"],
  ])("refuses %j", (change, error) => {
    expect(buildRule(fields(change))).toEqual({ ok: false, error });
  });
});

it.each<Rule>([
  { type: "distinct_hosts", min: 5, category: "crafts" },
  { type: "distinct_hosts", min: 1 },
  { type: "all_towns" },
  { type: "distinct_towns", min: 3 },
  { type: "event_stamps", event: "liwa-festival-2026", min: 3 },
  { type: "event_stamps", event: ["a", "b"], min: 2 },
  { type: "curated", min: 2 },
  { type: "stories_heard", min: 5 },
  { type: "events_attended", min: 2 },
  { type: "young_hosts", min: 3 },
  { type: "category_count", min: 4 },
])("opening and saving $type without changes keeps it the same", (rule) => {
  expect(buildRule(ruleFields(rule, "distinct_hosts"))).toEqual({
    ok: true,
    rule,
  });
});
