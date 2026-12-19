import type { Bilingual } from "./types";

// Conversations, as both sides see them. Rows come back through row-level
// security: only the visitor and that host's phones can read them.

export type Enquiry = {
  id: string;
  kind: "question" | "booking";
  status: "new" | "replied" | "closed";
  offering: Bilingual | null;
  preferredDate: string | null; // YYYY-MM-DD
  partySize: number | null;
  /** Exactly as the database sent it, to mark everything up to here as read. */
  lastMessageAt: string;
  visitorUnread: boolean;
  hostUnread: boolean;
};

export type ThreadMessage = {
  id: string;
  fromHost: boolean;
  body: string;
  at: string;
};

/** Newest replies shown in one conversation. */
export const THREAD_LIMIT = 200;

export const ENQUIRY_SELECT =
  "id, kind, status, message, offering_title_en, offering_title_ar, preferred_date, party_size, last_message_at, visitor_unread, host_unread, created_at, enquiry_messages(id, from_host, body, created_at)";

type Row = Record<string, unknown>;
const textOrNull = (v: unknown) => (typeof v === "string" && v ? v : null);

export function mapEnquiry(r: Row): Enquiry {
  const en = textOrNull(r.offering_title_en);
  const ar = textOrNull(r.offering_title_ar);
  return {
    id: String(r.id),
    kind: r.kind === "booking" ? "booking" : "question",
    status: r.status === "closed" || r.status === "replied" ? r.status : "new",
    offering: en || ar ? { en: en ?? "", ar: ar ?? "" } : null,
    preferredDate: textOrNull(r.preferred_date),
    partySize: typeof r.party_size === "number" ? r.party_size : null,
    lastMessageAt: String(r.last_message_at),
    visitorUnread: r.visitor_unread === true,
    hostUnread: r.host_unread === true,
  };
}

/**
 * The opening message and the replies, oldest first. Replies are read newest
 * first, so a very long conversation keeps its end.
 */
export function mapMessages(r: Row): ThreadMessage[] {
  const rows = (
    Array.isArray(r.enquiry_messages) ? r.enquiry_messages : []
  ) as Row[];
  const replies = rows
    .map((m) => ({
      id: String(m.id),
      fromHost: m.from_host === true,
      body: String(m.body),
      at: String(m.created_at),
    }))
    .reverse();
  const opening = textOrNull(r.message);
  if (!opening) return replies;
  return [
    {
      id: String(r.id),
      fromHost: false,
      body: opening,
      at: String(r.created_at),
    },
    ...replies,
  ];
}

/** Open conversations first, then closed ones; newest first in each. */
export function openFirst<T extends { enquiry: Enquiry }>(list: T[]): T[] {
  const closed = (x: T) => Number(x.enquiry.status === "closed");
  return [...list].sort((a, b) => closed(a) - closed(b));
}
