import { describe, expect, it } from "vitest";
import { levelFor, nextLevelProgress } from "./levels";
import { dubaiDay } from "@/lib/time/dubai";

describe("levels", () => {
  it("follows the spec thresholds", () => {
    expect(levelFor(0, 0)).toBeNull();
    expect(levelFor(1, 0)).toBe("guest");
    expect(levelFor(9, 5)).toBe("guest");
    expect(levelFor(10, 0)).toBe("companion");
    expect(levelFor(25, 1)).toBe("companion"); // needs 2 events
    expect(levelFor(25, 2)).toBe("friend");
  });

  it("reports what's needed for the next level", () => {
    expect(nextLevelProgress(0, 0)).toEqual({
      next: "guest",
      hostsNeeded: 1,
      eventsNeeded: 0,
    });
    expect(nextLevelProgress(3, 0)).toEqual({
      next: "companion",
      hostsNeeded: 7,
      eventsNeeded: 0,
    });
    expect(nextLevelProgress(26, 1)).toEqual({
      next: "friend",
      hostsNeeded: 0,
      eventsNeeded: 1,
    });
    expect(nextLevelProgress(30, 3)).toBeNull();
  });
});

describe("dubaiDay", () => {
  it("uses Asia/Dubai (UTC+4)", () => {
    expect(dubaiDay(Date.UTC(2026, 11, 15, 19, 59))).toBe("2026-12-15");
    expect(dubaiDay(Date.UTC(2026, 11, 15, 20, 0))).toBe("2026-12-16");
  });
});
