// View models shared by server and client components. Bilingual fields stay
// paired (`en`/`ar`) so components pick by locale.

export type Bilingual = { en: string; ar: string };

export type TownView = { slug: string; name: Bilingual };

export type CategoryView = {
  slug: string;
  name: Bilingual;
  icon: CategoryIcon;
};

export type CategoryIcon =
  "sadu" | "palm" | "dallah" | "dune" | "falcon" | "dhow";

export type EventView = { slug: string; name: Bilingual; colorToken: string };

export type HostSummary = {
  id: string;
  slug: string;
  name: Bilingual;
  isSample: boolean;
  isYoung: boolean;
  town: TownView;
  categories: CategoryView[];
};

export type StampView = {
  id: string;
  stampDay: string; // YYYY-MM-DD (Asia/Dubai)
  verification: "online" | "offline";
  host: HostSummary;
  event: EventView | null;
};

export function pick(text: Bilingual, locale: string): string {
  return locale === "ar" ? text.ar || text.en : text.en || text.ar;
}
