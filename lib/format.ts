// Locale-aware formatting. Western digits in both languages (decision 15 Dec).

export function intlLocale(locale: string): string {
  return locale === "ar" ? "ar-AE-u-nu-latn" : "en-GB";
}

/** "2026-12-15" → "15 Dec 2026" / "15 ديسمبر 2026". */
export function formatDay(day: string, locale: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

const ARABIC_SCRIPT = /\p{Script=Arabic}/u;

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  // Arabic letters join into a (fake) word, so use only the first letter.
  if (ARABIC_SCRIPT.test(name)) return parts[0]?.[0] ?? "";
  return parts
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

/** Clock time in Al Dhafra, e.g. "14:05". */
export function formatTime(ms: number, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Dubai",
  }).format(new Date(ms));
}

/** "20 Dec, 14:05" in Al Dhafra time, for messages. */
export function formatDayTime(ms: number, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Dubai",
  }).format(new Date(ms));
}

/** Dirhams without the currency: "25", "25.50", "1,250". */
export function formatAmount(aed: number, locale: string): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    minimumFractionDigits: Number.isInteger(aed) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(aed);
}
