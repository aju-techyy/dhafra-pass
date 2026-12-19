import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { one } from "@/lib/data/mappers";
import { recordProgress } from "@/lib/data/progress";
import type { ClaimHost, ClaimRepo, StoredStamp } from "./claim-service";

type Row = Record<string, unknown>;

function toStored(r: Row): StoredStamp {
  return {
    id: String(r.id),
    hostId: String(r.host_id),
    stampDay: String(r.stamp_day),
    eventId: (r.event_id as string | null) ?? null,
    verification: r.verification === "offline" ? "offline" : "online",
  };
}

function fail(context: string, message: string): never {
  throw new Error(`claim repo: ${context}: ${message}`);
}

/** ClaimRepo backed by Supabase. Must be given the SERVICE-ROLE client. */
export function supabaseClaimRepo(admin: SupabaseClient): ClaimRepo {
  return {
    async countRecentAttempts(visitorId, sinceMs) {
      const { count, error } = await admin
        .from("claim_attempts")
        .select("id", { count: "exact", head: true })
        .eq("visitor_id", visitorId)
        .gte("created_at", new Date(sinceMs).toISOString());
      if (error) fail("countRecentAttempts", error.message);
      return count ?? 0;
    },

    async recordAttempt(visitorId) {
      const { error } = await admin
        .from("claim_attempts")
        .insert({ visitor_id: visitorId });
      if (error) fail("recordAttempt", error.message);
    },

    async findHostByShortId(shortId): Promise<ClaimHost | null> {
      const { data, error } = await admin
        .from("hosts")
        .select("id, short_id, slug, status, town_id, host_secrets(secret)")
        .eq("short_id", shortId)
        .maybeSingle();
      if (error) fail("findHostByShortId", error.message);
      if (!data) return null;
      const secret = one((data as Row).host_secrets)?.secret;
      if (typeof secret !== "string") return null;
      return {
        id: data.id,
        shortId: data.short_id,
        slug: data.slug,
        status: data.status,
        townId: data.town_id,
        secret,
      };
    },

    async isManager(visitorId, hostId) {
      const { count, error } = await admin
        .from("host_managers")
        .select("host_id", { count: "exact", head: true })
        .eq("user_id", visitorId)
        .eq("host_id", hostId);
      if (error) fail("isManager", error.message);
      return (count ?? 0) > 0;
    },

    async countOfflineStampsOnDay(visitorId, day) {
      const { count, error } = await admin
        .from("stamps")
        .select("id", { count: "exact", head: true })
        .eq("visitor_id", visitorId)
        .eq("stamp_day", day)
        .eq("verification", "offline");
      if (error) fail("countOfflineStampsOnDay", error.message);
      return count ?? 0;
    },

    async findStamp(visitorId, hostId, day) {
      const { data, error } = await admin
        .from("stamps")
        .select("id, host_id, stamp_day, event_id, verification")
        .eq("visitor_id", visitorId)
        .eq("host_id", hostId)
        .eq("stamp_day", day)
        .maybeSingle();
      if (error) fail("findStamp", error.message);
      return data ? toStored(data) : null;
    },

    async findEventId(atMs, townId) {
      const at = new Date(atMs).toISOString();
      const { data, error } = await admin
        .from("events")
        .select("id, starts_at, ends_at")
        .lte("starts_at", at)
        .gt("ends_at", at)
        .or(`town_id.is.null,town_id.eq.${townId}`);
      if (error) fail("findEventId", error.message);
      // Several matches: the shortest (most specific) event wins.
      const sorted = (data ?? []).sort(
        (a, b) =>
          Date.parse(a.ends_at) -
          Date.parse(a.starts_at) -
          (Date.parse(b.ends_at) - Date.parse(b.starts_at)),
      );
      return sorted[0]?.id ?? null;
    },

    async insertStamp(input) {
      const { data, error } = await admin
        .from("stamps")
        .insert({
          visitor_id: input.visitorId,
          host_id: input.hostId,
          event_id: input.eventId,
          step: input.step,
          scanned_at: new Date(input.scannedAtMs).toISOString(),
          verification: input.verification,
        })
        .select("id, host_id, stamp_day, event_id, verification")
        .single();
      if (error) {
        if (error.code === "23505") return null; // already stamped today
        fail("insertStamp", error.message);
      }
      return toStored(data);
    },

    recordProgress: (visitorId) => recordProgress(admin, visitorId),

    async visitorStats(visitorId) {
      const { data, error } = await admin
        .from("stamps")
        .select("host_id, event_id")
        .eq("visitor_id", visitorId);
      if (error) fail("visitorStats", error.message);
      const rows = data ?? [];
      return {
        distinctHosts: new Set(rows.map((r) => r.host_id)).size,
        eventsAttended: new Set(rows.map((r) => r.event_id).filter(Boolean))
          .size,
      };
    },
  };
}
