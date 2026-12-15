import "server-only";

import { levelFor, nextLevelProgress, type Level } from "@/lib/progress/levels";
import { createClient } from "@/lib/supabase/server";
import { mapStampView, STAMP_VIEW_SELECT } from "./mappers";
import type { HostSummary, StampView } from "./types";

/** The signed-in visitor's stamps, newest first (RLS: own rows only). */
export async function getMyStamps(userId: string): Promise<StampView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stamps")
    .select(STAMP_VIEW_SELECT)
    .eq("visitor_id", userId)
    .order("claimed_at", { ascending: false });
  if (error) throw new Error(`getMyStamps: ${error.message}`);
  return (data ?? [])
    .map(mapStampView)
    .filter((s): s is StampView => s !== null);
}

export type PassportStats = {
  peopleMet: number;
  towns: number;
  eventsAttended: number;
  level: Level | null;
  next: ReturnType<typeof nextLevelProgress>;
};

export function passportStats(stamps: StampView[]): PassportStats {
  const hosts = new Set(stamps.map((s) => s.host.id));
  const towns = new Set(stamps.map((s) => s.host.town.slug));
  const events = new Set(stamps.map((s) => s.event?.slug).filter(Boolean));
  return {
    peopleMet: hosts.size,
    towns: towns.size,
    eventsAttended: events.size,
    level: levelFor(hosts.size, events.size),
    next: nextLevelProgress(hosts.size, events.size),
  };
}

/** One entry per person met, most recent meeting first. */
export function peopleMet(
  stamps: StampView[],
): { host: HostSummary; lastDay: string }[] {
  const seen = new Map<string, { host: HostSummary; lastDay: string }>();
  for (const s of stamps) {
    if (!seen.has(s.host.id))
      seen.set(s.host.id, { host: s.host, lastDay: s.stampDay });
  }
  return [...seen.values()];
}
