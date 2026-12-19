"use server";

import { z } from "zod";
import { requireVisitor } from "@/lib/auth/require-visitor";
import { networkKey, takeAttempt } from "@/lib/limits";
import { enquiryError, enquirySchema } from "@/lib/messages/rules";
import {
  addMessage,
  readSchema,
  replySchema,
  type SendError,
  type SendResult,
} from "@/lib/messages/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { dubaiDay } from "@/lib/time/dubai";

/** What a visitor can do to stay in touch: follow, ask, book and reply. */

const fail = (error: SendError): { ok: false; error: SendError } => ({
  ok: false,
  error,
});

const TEN_MIN_S = 10 * 60;
const HOUR_S = 60 * 60;

const followSchema = z.object({ hostId: z.uuid(), follow: z.boolean() });

export async function setFollowing(input: unknown): Promise<SendResult> {
  const viewer = await requireVisitor();
  const parsed = followSchema.safeParse(input);
  if (!parsed.success) return fail("failed");
  const { hostId, follow } = parsed.data;
  try {
    const admin = createAdminClient();
    if (!(await takeAttempt(admin, `follow:${viewer.userId}`, 60, TEN_MIN_S)))
      return fail("rate_limited");
    if (!follow) {
      const { error } = await admin
        .from("follows")
        .delete()
        .eq("visitor_id", viewer.userId)
        .eq("host_id", hostId);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { data: host, error: hostError } = await admin
      .from("hosts")
      .select("id")
      .eq("id", hostId)
      .eq("status", "approved")
      .maybeSingle();
    if (hostError) throw new Error(hostError.message);
    if (!host) return fail("unavailable");
    const { error } = await admin
      .from("follows")
      .upsert(
        { visitor_id: viewer.userId, host_id: hostId },
        { onConflict: "visitor_id,host_id", ignoreDuplicates: true },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  } catch (e) {
    console.error("setFollowing", e);
    return fail("failed");
  }
}

/** A question or a booking request. Safe to send twice with the same requestId. */
export async function sendEnquiry(
  input: unknown,
): Promise<{ ok: true; id: string } | { ok: false; error: SendError }> {
  const viewer = await requireVisitor();
  const parsed = enquirySchema(dubaiDay(Date.now())).safeParse(input);
  if (!parsed.success) return fail(enquiryError(parsed.error) ?? "failed");
  const v = parsed.data;
  try {
    const admin = createAdminClient();
    const alreadySent = async () => {
      const { data, error } = await admin
        .from("enquiries")
        .select("id")
        .eq("request_id", v.requestId)
        .eq("visitor_id", viewer.userId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ? ({ ok: true, id: String(data.id) } as const) : null;
    };
    const sent = await alreadySent();
    if (sent) return sent;

    // Passports are free to make, so the network is limited as well. Generous:
    // a whole event may share one Wi-Fi.
    if (
      !(await takeAttempt(admin, `enquiry:${viewer.userId}`, 10, HOUR_S)) ||
      !(await takeAttempt(admin, await networkKey("enquiry"), 200, HOUR_S))
    )
      return fail("rate_limited");

    const [host, offering] = await Promise.all([
      admin
        .from("hosts")
        .select("id")
        .eq("id", v.hostId)
        .eq("status", "approved")
        .maybeSingle(),
      v.offeringId
        ? admin
            .from("offerings")
            .select("id, title_en, title_ar")
            .eq("id", v.offeringId)
            .eq("host_id", v.hostId)
            .eq("active", true)
            .maybeSingle()
        : { data: null, error: null },
    ]);
    const readError = host.error ?? offering.error;
    if (readError) throw new Error(readError.message);
    if (!host.data) return fail("unavailable");
    if (v.offeringId && !offering.data) return fail("offering");

    const { data, error } = await admin
      .from("enquiries")
      .insert({
        visitor_id: viewer.userId,
        host_id: v.hostId,
        offering_id: offering.data?.id ?? null,
        offering_title_en: offering.data?.title_en ?? null,
        offering_title_ar: offering.data?.title_ar ?? null,
        kind: v.kind,
        message: v.message,
        preferred_date: v.kind === "booking" ? v.preferredDate : null,
        party_size: v.kind === "booking" ? v.partySize : null,
        request_id: v.requestId,
      })
      .select("id")
      .single();
    if (error?.code === "23505") return (await alreadySent()) ?? fail("failed");
    if (error) throw new Error(error.message);
    return { ok: true, id: String(data.id) };
  } catch (e) {
    console.error("sendEnquiry", e);
    return fail("failed");
  }
}

export async function sendVisitorMessage(input: unknown): Promise<SendResult> {
  const viewer = await requireVisitor();
  const parsed = replySchema.safeParse(input);
  if (!parsed.success) return fail("message");
  try {
    const admin = createAdminClient();
    if (!(await takeAttempt(admin, `message:${viewer.userId}`, 30, TEN_MIN_S)))
      return fail("rate_limited");
    // Their own conversation, with a host who isn't paused.
    const { data, error } = await admin
      .from("enquiries")
      .select("id, host:hosts!inner(status)")
      .eq("id", parsed.data.enquiryId)
      .eq("visitor_id", viewer.userId)
      .eq("host.status", "approved")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail("unavailable");
    return await addMessage(admin, {
      ...parsed.data,
      fromHost: false,
      senderId: viewer.userId,
    });
  } catch (e) {
    console.error("sendVisitorMessage", e);
    return fail("failed");
  }
}

/** Nothing newer than what was on screen is marked as read. */
export async function markVisitorRead(
  input: unknown,
): Promise<{ ok: boolean }> {
  const viewer = await requireVisitor();
  const parsed = readSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { error } = await createAdminClient()
    .from("enquiries")
    .update({ visitor_unread: false })
    .eq("id", parsed.data.enquiryId)
    .eq("visitor_id", viewer.userId)
    .lte("last_message_at", parsed.data.seenAt);
  return { ok: !error };
}
