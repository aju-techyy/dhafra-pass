"use client";

import { useEffect } from "react";
import { markHostRead } from "@/lib/actions/host-messages";
import { markVisitorRead } from "@/lib/actions/visitor-network";
import { READ_EVENT } from "@/lib/messages/use-unread";

/** The conversation is on screen: marks it read up to `seenAt`. */
export function MarkRead({
  enquiryId,
  hostId,
  seenAt,
  unread,
}: {
  enquiryId: string;
  /** Set on a host phone. */
  hostId?: string;
  seenAt: string;
  unread: boolean;
}) {
  useEffect(() => {
    if (!unread) return;
    const read = hostId
      ? markHostRead({ hostId, enquiryId, seenAt })
      : markVisitorRead({ enquiryId, seenAt });
    read
      .then(() => window.dispatchEvent(new Event(READ_EVENT)))
      .catch(() => undefined);
  }, [enquiryId, hostId, seenAt, unread]);
  return null;
}
