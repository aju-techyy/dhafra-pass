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

/** A completed collection, as shown in the stamp moment and on its page. */
export type EarnedCollection = {
  slug: string;
  name: Bilingual;
  description: Bilingual;
  /** Category motif, or null for town, event and curated collections. */
  icon: CategoryIcon | null;
  /** Name of a colour token in globals.css, e.g. "cat-crafts". */
  colorToken: string;
};

export type EarnedAchievement = {
  slug: string;
  name: Bilingual;
  description: Bilingual;
  icon: string;
};

export type OfferingKind = "product" | "experience" | "service";

export type StoryStatus = "pending" | "published" | "rejected";

/** The English text: none, waiting for a person to approve it, or approved. */
export type SubtitleStatus = "none" | "draft" | "approved";

export type HostStatus = "pending" | "approved" | "suspended";

/** A story with its content and status, for its host and for organisers. */
export type ReviewStory = {
  id: string;
  title: Bilingual;
  status: StoryStatus;
  isSample: boolean;
  day: string; // YYYY-MM-DD (Asia/Dubai)
  audioUrl: string | null;
  transcriptAr: string | null;
  subtitleEn: string | null;
  subtitleStatus: SubtitleStatus;
  /** The English started as a machine translation. */
  translated: boolean;
};

/** For the organisers' review screen: whose story it is as well. */
export type AdminStory = ReviewStory & {
  host: { id: string; name: Bilingual; status: HostStatus } | null;
};

export function pick(text: Bilingual, locale: string): string {
  return locale === "ar" ? text.ar || text.en : text.en || text.ar;
}
