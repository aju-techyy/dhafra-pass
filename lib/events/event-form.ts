import { z } from "zod";

/** Names of colour tokens in globals.css (the database allows only these). */
export const EVENT_COLORS = [
  "event-liwa",
  "event-dhafra",
  "event-default",
] as const;
export type EventColor = (typeof EVENT_COLORS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 366;
const day = z.iso.date();

/**
 * First and last day (both included) as the moments an event starts and ends in
 * Al Dhafra (UTC+4 all year). The end is the midnight after the last day. Null
 * when a day is missing or wrong, or the last day is before the first.
 */
export function eventPeriod(
  firstDay: string,
  lastDay: string,
): { startsAt: string; endsAt: string } | null {
  if (!day.safeParse(firstDay).success || !day.safeParse(lastDay).success)
    return null;
  const start = Date.parse(`${firstDay}T00:00:00+04:00`);
  const end = Date.parse(`${lastDay}T00:00:00+04:00`) + DAY_MS;
  if (end <= start || end - start > MAX_DAYS * DAY_MS) return null;
  return {
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(end).toISOString(),
  };
}
