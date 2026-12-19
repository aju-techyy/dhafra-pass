import type { Enquiry, ThreadMessage } from "@/lib/data/enquiries";
import type { Bilingual, HostSummary } from "@/lib/data/types";
import type { NewlyEarned } from "@/lib/stamps/claim-service";

/**
 * Everything the simulation shows is made up and written here. Nobody in it
 * exists, and nothing is read from or saved to the database (demo.test.ts).
 */

/** One scene at a time; on a small screen only the phone named here is shown. */
export const SCENES = [
  { key: "start", phone: "visitor" },
  { key: "show", phone: "host" },
  { key: "scan", phone: "visitor" },
  { key: "stamp", phone: "visitor" },
  { key: "story", phone: "visitor" },
  { key: "follow", phone: "visitor" },
  { key: "book", phone: "visitor" },
  { key: "reply", phone: "host" },
  { key: "back", phone: "visitor" },
  { key: "reward", phone: "host" },
] as const;

export type SceneKey = (typeof SCENES)[number]["key"];

/** Ten scenes, about 90 seconds. */
export const SCENE_MS = 9_000;

export const VISITOR: Bilingual = { en: "Sara", ar: "سارة" };

export const HOST: HostSummary = {
  id: "simulation-host",
  slug: "simulation",
  name: { en: "Umm Rashid", ar: "أم راشد" },
  isSample: true,
  isYoung: false,
  town: { slug: "liwa", name: { en: "Liwa", ar: "ليوا" } },
  categories: [
    {
      slug: "crafts",
      name: { en: "Hands of Al Dhafra", ar: "أيادي الظفرة" },
      icon: "sadu",
    },
  ],
};

export const FIRST_DAY = "2026-12-19";
export const SECOND_DAY = "2026-12-26";

/** Plain text, so scanning the picture with a real phone opens nothing. */
export const QR_TEXT = "Dhafra Pass - Simulation";

export const EARNED: NewlyEarned = {
  collections: [],
  achievements: [
    {
      slug: "first-stamp",
      name: { en: "First stamp", ar: "الختم الأول" },
      description: { en: "", ar: "" },
      icon: "stamp",
    },
  ],
  level: "guest",
};

export const STORY = {
  title: { en: "My mother's loom", ar: "نول أمي" },
  transcriptAr: "تعلمت السدو من أمي. كل لون عندنا له حكاية.",
  subtitleEn:
    "I learned Sadu weaving from my mother. For us, every colour has a story.",
  translated: false,
};

export const REWARD: Bilingual = { en: "A Sadu bracelet", ar: "سوار سدو" };

export const BOOKING: Enquiry = {
  id: "simulation-booking",
  kind: "booking",
  status: "new",
  offering: { en: "An hour at the loom", ar: "ساعة مع النول" },
  preferredDate: SECOND_DAY,
  partySize: 2,
  lastMessageAt: "2026-12-19T17:20:00+04:00",
  visitorUnread: false,
  hostUnread: false,
};

const NOTE: Bilingual = {
  en: "I'd love to bring my sister.",
  ar: "أحب أن أحضر مع أختي.",
};
const REPLY: Bilingual = {
  en: "You're both welcome! See you Saturday.",
  ar: "حياكما! أراكما يوم السبت.",
};

export function thread(locale: string, replied: boolean): ThreadMessage[] {
  const text = (b: Bilingual) => (locale === "ar" ? b.ar : b.en);
  const note = {
    id: "note",
    fromHost: false,
    body: text(NOTE),
    at: "2026-12-19T17:20:00+04:00",
  };
  const reply = {
    id: "reply",
    fromHost: true,
    body: text(REPLY),
    at: "2026-12-19T17:45:00+04:00",
  };
  return replied ? [note, reply] : [note];
}
