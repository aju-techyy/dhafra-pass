import { z } from "zod";
import { cleanText } from "@/lib/validation";

// Limits and checks for enquiries. The database has the same limits (0008).

export const MAX_MESSAGE = 1000;
export const MAX_PARTY = 50;
/** Bookings can be asked for up to a year ahead. */
const BOOKING_DAYS = 365;

/** YYYY-MM-DD `days` after `day`. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

export const lastBookingDay = (today: string) => addDays(today, BOOKING_DAYS);

export const messageText = cleanText(MAX_MESSAGE).pipe(z.string().min(1));

export type EnquiryError = "message" | "offering" | "date" | "party";

const shared = { hostId: z.uuid(), requestId: z.uuid() };

/** `today` is the day in Al Dhafra, so a booking is never in the past there. */
export const enquirySchema = (today: string) =>
  z.discriminatedUnion("kind", [
    z.object({
      ...shared,
      kind: z.literal("question"),
      offeringId: z.uuid().nullable(),
      message: messageText,
    }),
    z.object({
      ...shared,
      kind: z.literal("booking"),
      offeringId: z.uuid(),
      message: cleanText(MAX_MESSAGE),
      preferredDate: z.iso
        .date()
        .refine((d) => d >= today && d <= lastBookingDay(today)),
      partySize: z.number().int().min(1).max(MAX_PARTY),
    }),
  ]);

const FIELD_ERRORS: Record<string, EnquiryError> = {
  message: "message",
  offeringId: "offering",
  preferredDate: "date",
  partySize: "party",
};

/** The first field to fix, or null if the request itself was malformed. */
export function enquiryError(error: z.ZodError): EnquiryError | null {
  for (const issue of error.issues) {
    const field = FIELD_ERRORS[String(issue.path[0])];
    if (field) return field;
  }
  return null;
}
