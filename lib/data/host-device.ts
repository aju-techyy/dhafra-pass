import "server-only";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dubaiDay } from "@/lib/time/dubai";
import { one } from "./mappers";
import type { Bilingual } from "./types";

export type ManagedHost = {
  id: string;
  shortId: string;
  slug: string;
  name: Bilingual;
  status: "pending" | "approved" | "suspended";
  isSample: boolean;
};

/** Hosts this device manages (RLS: own host_managers rows + hosts it manages). */
export async function getManagedHosts(userId: string): Promise<ManagedHost[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("host_managers")
    .select(
      "created_at, host:hosts(id, short_id, slug, name_en, name_ar, status, is_sample)",
    )
    .eq("user_id", userId)
    .order("created_at");
  if (error) throw new Error(`getManagedHosts: ${error.message}`);
  return (data ?? [])
    .map((r) => one(r.host))
    .filter((h): h is Record<string, unknown> => h !== null)
    .map((h) => ({
      id: String(h.id),
      shortId: String(h.short_id),
      slug: String(h.slug),
      name: { en: String(h.name_en), ar: String(h.name_ar) },
      status: (h.status as ManagedHost["status"]) ?? "pending",
      isSample: h.is_sample === true,
    }));
}

/** Picks the host from ?h=<id> if this device manages it, else the first one. */
export function selectHost(
  hosts: ManagedHost[],
  requested: unknown,
): ManagedHost | null {
  const id = z.uuid().safeParse(requested);
  if (id.success) {
    const match = hosts.find((h) => h.id === id.data);
    if (match) return match;
  }
  return hosts[0] ?? null;
}

/** Visitors stamped today (Asia/Dubai). RLS lets managers read their host's stamps. */
export async function visitorsToday(hostId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("stamps")
    .select("id", { count: "exact", head: true })
    .eq("host_id", hostId)
    .eq("stamp_day", dubaiDay(Date.now()));
  return count ?? 0;
}
