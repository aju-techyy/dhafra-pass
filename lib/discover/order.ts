import type { HostSummary } from "@/lib/data/types";

/**
 * Splits hosts into the ones matching the visitor's interests (best match
 * first) and everyone else. The order within equal matches stays as it was.
 */
export function splitByInterest<T extends Pick<HostSummary, "categories">>(
  hosts: T[],
  interests: string[],
): { matching: T[]; others: T[] } {
  const wanted = new Set(interests);
  const score = (h: T) => h.categories.filter((c) => wanted.has(c.slug)).length;
  return {
    matching: hosts
      .filter((h) => score(h) > 0)
      .sort((a, b) => score(b) - score(a)),
    others: hosts.filter((h) => score(h) === 0),
  };
}
