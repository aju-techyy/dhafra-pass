import "server-only";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  ENQUIRY_SELECT,
  mapEnquiry,
  mapMessages,
  openFirst,
  THREAD_LIMIT,
  type Enquiry,
  type ThreadMessage,
} from "./enquiries";
import { HOST_SUMMARY_SELECT, mapHostSummary } from "./mappers";
import type { HostSummary } from "./types";

// The visitor's side: who to meet, who they follow, and their conversations.
// Everything is read as the signed-in visitor (RLS: own rows only).

/** Every approved host, by name. */
export async function getApprovedHosts(): Promise<HostSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hosts")
    .select(HOST_SUMMARY_SELECT)
    .eq("status", "approved")
    .order("name_en");
  if (error) throw new Error(`getApprovedHosts: ${error.message}`);
  return (data ?? [])
    .map(mapHostSummary)
    .filter((h): h is HostSummary => h !== null);
}

/** Ids of the categories this visitor picked. */
export async function getMyInterests(userId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("interests")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`getMyInterests: ${error.message}`);
  return (data?.interests as string[] | undefined) ?? [];
}

/** Hosts this visitor follows, newest first. Suspended hosts are left out. */
export async function getFollowedHosts(userId: string): Promise<HostSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("follows")
    .select(`host:hosts(${HOST_SUMMARY_SELECT})`)
    .eq("visitor_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`getFollowedHosts: ${error.message}`);
  return (data ?? [])
    .map((r) => mapHostSummary(r.host))
    .filter((h): h is HostSummary => h !== null);
}

export async function isFollowing(
  userId: string,
  hostId: string,
): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("follows")
    .select("host_id")
    .eq("visitor_id", userId)
    .eq("host_id", hostId)
    .maybeSingle();
  if (error) throw new Error(`isFollowing: ${error.message}`);
  return data !== null;
}

/** Which of these hosts offer something right now. */
export async function hostsWithOfferings(
  hostIds: string[],
): Promise<Set<string>> {
  if (hostIds.length === 0) return new Set();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("offerings")
    .select("host_id")
    .eq("active", true)
    .in("host_id", hostIds);
  if (error) throw new Error(`hostsWithOfferings: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.host_id)));
}

export type MyEnquiry = {
  enquiry: Enquiry;
  /** null when the host is paused: their page isn't public then. */
  host: HostSummary | null;
  messages: ThreadMessage[];
};

const MY_SELECT = `${ENQUIRY_SELECT}, host:hosts(${HOST_SUMMARY_SELECT})`;

function toMyEnquiry(row: Record<string, unknown>): MyEnquiry {
  return {
    enquiry: mapEnquiry(row),
    host: mapHostSummary(row.host),
    messages: mapMessages(row),
  };
}

/** The visitor's conversations, each with its latest message only. */
export async function getMyEnquiries(userId: string): Promise<MyEnquiry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("enquiries")
    .select(MY_SELECT)
    .eq("visitor_id", userId)
    .order("last_message_at", { ascending: false })
    .order("created_at", {
      referencedTable: "enquiry_messages",
      ascending: false,
    })
    .limit(1, { referencedTable: "enquiry_messages" })
    .limit(100);
  if (error) throw new Error(`getMyEnquiries: ${error.message}`);
  return openFirst((data ?? []).map(toMyEnquiry));
}

export async function getMyThread(
  userId: string,
  enquiryId: unknown,
): Promise<MyEnquiry | null> {
  const id = z.uuid().safeParse(enquiryId);
  if (!id.success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("enquiries")
    .select(MY_SELECT)
    .eq("visitor_id", userId)
    .eq("id", id.data)
    .order("created_at", {
      referencedTable: "enquiry_messages",
      ascending: false,
    })
    .limit(THREAD_LIMIT, { referencedTable: "enquiry_messages" })
    .maybeSingle();
  if (error) throw new Error(`getMyThread: ${error.message}`);
  return data ? toMyEnquiry(data) : null;
}
