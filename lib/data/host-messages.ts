import "server-only";

import { z } from "zod";
import { requireManagedHost } from "@/lib/auth/require-host";
import { createAdminClient } from "@/lib/supabase/admin";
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

// What a host phone can read of its conversations. Every function checks the
// caller first (host-access.test.ts). Messages are read as the signed-in phone,
// so row-level security applies as well; only the names need the secret key.

export type HostEnquiry = {
  enquiry: Enquiry;
  visitorName: string | null;
  messages: ThreadMessage[];
};

const HOST_SELECT = `${ENQUIRY_SELECT}, visitor_id`;

type Row = Record<string, unknown>;

async function withNames(rows: Row[]): Promise<HostEnquiry[]> {
  if (rows.length === 0) return [];
  const { data, error } = await createAdminClient()
    .from("profiles")
    .select("id, display_name")
    .in("id", [...new Set(rows.map((r) => String(r.visitor_id)))]);
  if (error) throw new Error(`withNames: ${error.message}`);
  const names = new Map<string, string | null>(
    (data ?? []).map((p) => [p.id, p.display_name]),
  );
  return rows.map((r) => ({
    enquiry: mapEnquiry(r),
    visitorName: names.get(String(r.visitor_id)) ?? null,
    messages: mapMessages(r),
  }));
}

/** This host's conversations, each with its latest message only. */
export async function listHostEnquiries(
  hostId: string,
): Promise<HostEnquiry[]> {
  const { host } = await requireManagedHost(hostId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("enquiries")
    .select(HOST_SELECT)
    .eq("host_id", host.id)
    .order("last_message_at", { ascending: false })
    .order("created_at", {
      referencedTable: "enquiry_messages",
      ascending: false,
    })
    .limit(1, { referencedTable: "enquiry_messages" })
    .limit(200);
  if (error) throw new Error(`listHostEnquiries: ${error.message}`);
  return openFirst(await withNames(data ?? []));
}

export async function getHostThread(
  hostId: string,
  enquiryId: unknown,
): Promise<HostEnquiry | null> {
  const { host } = await requireManagedHost(hostId);
  const id = z.uuid().safeParse(enquiryId);
  if (!id.success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("enquiries")
    .select(HOST_SELECT)
    .eq("host_id", host.id)
    .eq("id", id.data)
    .order("created_at", {
      referencedTable: "enquiry_messages",
      ascending: false,
    })
    .limit(THREAD_LIMIT, { referencedTable: "enquiry_messages" })
    .maybeSingle();
  if (error) throw new Error(`getHostThread: ${error.message}`);
  return data ? (await withNames([data]))[0] : null;
}
