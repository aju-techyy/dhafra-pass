// Al Dhafra is in Asia/Dubai (UTC+4, no daylight saving).

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dubai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today in Al Dhafra as YYYY-MM-DD. */
export const dubaiToday = () => dubaiDay(Date.now());

/** Calendar day in Asia/Dubai as YYYY-MM-DD. */
export function dubaiDay(ms: number): string {
  return dayFormatter.format(new Date(ms));
}
