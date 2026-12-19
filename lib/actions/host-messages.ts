"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireManagedHost } from "@/lib/auth/require-host";
import { takeAttempt } from "@/lib/limits";
import {
  addMessage,
  readSchema,
  replySchema,
  type SendError,
  type SendResult,
} from "@/lib/messages/send";
import { createAdminClient } from "@/lib/supabase/admin";

/** A host phone answering visitors. Every action checks the host itself. */

const fail = (error: SendError): SendResult => ({ ok: false, error });

/** True if this conversation belongs to this host. */
async function ownsEnquiry(
  admin: SupabaseClient,
  hostId: string,
  enquiryId: string,
): Promise<boolean> {
  const { data, error } = await admin
    .from("enquiries")
    .select("id")
    .eq("id", enquiryId)
    .eq("host_id", hostId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data !== null;
}

export async function replyToEnquiry(input: unknown): Promise<SendResult> {
  const { host, viewer } = await requireManagedHost(input);
  const parsed = replySchema.safeParse(input);
  if (!parsed.success) return fail("message");
  if (!host.approved) return fail("unavailable");
  try {
    const admin = createAdminClient();
    if (!(await takeAttempt(admin, `reply:${viewer.userId}`, 60, 10 * 60)))
      return fail("rate_limited");
    if (!(await ownsEnquiry(admin, host.id, parsed.data.enquiryId)))
      return fail("unavailable");
    return await addMessage(admin, {
      ...parsed.data,
      fromHost: true,
      senderId: viewer.userId,
    });
  } catch (e) {
    console.error("replyToEnquiry", e);
    return fail("failed");
  }
}

const closeSchema = z.object({ enquiryId: z.uuid(), closed: z.boolean() });

/** Closing stops new messages from both sides; the host can open it again. */
export async function setEnquiryClosed(input: unknown): Promise<SendResult> {
  const { host } = await requireManagedHost(input);
  const parsed = closeSchema.safeParse(input);
  if (!parsed.success) return fail("failed");
  const { enquiryId, closed } = parsed.data;
  try {
    const admin = createAdminClient();
    if (!(await ownsEnquiry(admin, host.id, enquiryId)))
      return fail("unavailable");
    let status = "closed";
    if (!closed) {
      const { data: last, error } = await admin
        .from("enquiry_messages")
        .select("from_host")
        .eq("enquiry_id", enquiryId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      status = last?.from_host ? "replied" : "new";
    }
    const { error } = await admin
      .from("enquiries")
      .update({ status })
      .eq("id", enquiryId)
      .eq("host_id", host.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  } catch (e) {
    console.error("setEnquiryClosed", e);
    return fail("failed");
  }
}

/** Nothing newer than what was on screen is marked as read. */
export async function markHostRead(input: unknown): Promise<{ ok: boolean }> {
  const { host } = await requireManagedHost(input);
  const parsed = readSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { error } = await createAdminClient()
    .from("enquiries")
    .update({ host_unread: false })
    .eq("id", parsed.data.enquiryId)
    .eq("host_id", host.id)
    .lte("last_message_at", parsed.data.seenAt);
  return { ok: !error };
}
