import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { messageText, type EnquiryError } from "./rules";

// Shared by both sides of a conversation. Callers check who is asking first.

export type SendError =
  EnquiryError | "closed" | "unavailable" | "rate_limited" | "failed";
export type SendResult = { ok: true } | { ok: false; error: SendError };

export const replySchema = z.object({
  enquiryId: z.uuid(),
  requestId: z.uuid(),
  body: messageText,
});

/** `seenAt` is the conversation's lastMessageAt as it was shown on screen. */
export const readSchema = z.object({
  enquiryId: z.uuid(),
  seenAt: z.iso.datetime({ offset: true }),
});

/** Adds a message. Sending the same requestId again changes nothing. */
export async function addMessage(
  admin: SupabaseClient,
  message: {
    enquiryId: string;
    requestId: string;
    body: string;
    fromHost: boolean;
    senderId: string;
  },
): Promise<SendResult> {
  const { data: sent, error: readError } = await admin
    .from("enquiry_messages")
    .select("id")
    .eq("request_id", message.requestId)
    .eq("enquiry_id", message.enquiryId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (sent) return { ok: true };

  const { error } = await admin.from("enquiry_messages").insert({
    enquiry_id: message.enquiryId,
    from_host: message.fromHost,
    sender_id: message.senderId,
    body: message.body,
    request_id: message.requestId,
  });
  // 23505: the same message arrived twice at the same moment.
  if (!error || error.code === "23505") return { ok: true };
  if (error.message.includes("enquiry_closed"))
    return { ok: false, error: "closed" };
  throw new Error(error.message);
}
