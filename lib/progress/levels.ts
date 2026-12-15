// Levels by different people met (BUILD_SPEC §4.1). Computed, never stored.

export type Level = "guest" | "companion" | "friend";

export const LEVEL_RULES = {
  guest: { minHosts: 1, minEvents: 0 },
  companion: { minHosts: 10, minEvents: 0 },
  friend: { minHosts: 25, minEvents: 2 },
} as const;

export function levelFor(
  distinctHosts: number,
  eventsAttended: number,
): Level | null {
  if (
    distinctHosts >= LEVEL_RULES.friend.minHosts &&
    eventsAttended >= LEVEL_RULES.friend.minEvents
  ) {
    return "friend";
  }
  if (distinctHosts >= LEVEL_RULES.companion.minHosts) return "companion";
  if (distinctHosts >= LEVEL_RULES.guest.minHosts) return "guest";
  return null;
}

/** People still needed for the next level (null at the top). */
export function nextLevelProgress(
  distinctHosts: number,
  eventsAttended: number,
): { next: Level; hostsNeeded: number; eventsNeeded: number } | null {
  const current = levelFor(distinctHosts, eventsAttended);
  const next: Level | null =
    current === null
      ? "guest"
      : current === "guest"
        ? "companion"
        : current === "companion"
          ? "friend"
          : null;
  if (!next) return null;
  const rule = LEVEL_RULES[next];
  return {
    next,
    hostsNeeded: Math.max(0, rule.minHosts - distinctHosts),
    eventsNeeded: Math.max(0, rule.minEvents - eventsAttended),
  };
}
