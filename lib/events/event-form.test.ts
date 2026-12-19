import { expect, it } from "vitest";
import { dubaiDay } from "@/lib/time/dubai";
import { eventPeriod } from "./event-form";

it("runs from the first midnight to the one after the last day", () => {
  expect(eventPeriod("2026-12-11", "2027-01-02")).toEqual({
    startsAt: "2026-12-10T20:00:00.000Z",
    endsAt: "2027-01-02T20:00:00.000Z",
  });
});

it("gives the same days back when it is opened again", () => {
  const { startsAt, endsAt } = eventPeriod("2026-12-31", "2026-12-31")!;
  expect(dubaiDay(Date.parse(startsAt))).toBe("2026-12-31");
  expect(dubaiDay(Date.parse(endsAt) - 1)).toBe("2026-12-31");
});

it.each([
  ["", "2026-12-12"],
  ["2026-12-12", ""],
  ["2026-12-12", "2026-12-11"],
  ["2026-02-30", "2026-03-01"],
  ["12/12/2026", "13/12/2026"],
  ["2026-01-01", "2028-01-01"],
])("refuses %j to %j", (first, last) => {
  expect(eventPeriod(first, last)).toBeNull();
});
