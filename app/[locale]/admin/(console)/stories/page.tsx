import { Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { isAdmin } from "@/lib/auth/require-admin";
import {
  countStories,
  listStories,
  STORIES_SHOWN,
} from "@/lib/data/admin-stories";
import { canTranslate } from "@/lib/stories/translate";
import { StoryReview } from "./story-review";

const FILTERS = ["pending", "published", "rejected", "all"] as const;

export default async function AdminStoriesPage({
  params,
  searchParams,
}: PageProps<"/[locale]/admin/stories">) {
  const { locale } = await params;
  const { status } = await searchParams;
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;

  // What needs doing comes first.
  const filter = FILTERS.find((f) => f === status) ?? "pending";
  const [t, ts, counts, stories] = await Promise.all([
    getTranslations("admin"),
    getTranslations("storyStatus"),
    countStories(),
    listStories(filter === "all" ? null : filter),
  ]);
  const total = {
    ...counts,
    all: counts.pending + counts.published + counts.rejected,
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title font-bold">{t("storiesTitle")}</h1>
        <Link
          href="/admin/stories/new"
          className={buttonVariants({
            size: "lg",
            className: "min-h-touch px-4",
          })}
        >
          <Plus aria-hidden="true" />
          {t("addStory")}
        </Link>
      </div>

      <nav aria-label={t("storiesTitle")} className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={`/admin/stories?status=${f}`}
            aria-current={f === filter ? "page" : undefined}
            className={buttonVariants({
              variant: f === filter ? "default" : "outline",
              size: "lg",
              className: "min-h-touch px-4",
            })}
          >
            {f === "all" ? t("filterAll") : ts(f)} · {total[f]}
          </Link>
        ))}
      </nav>

      {stories.length === 0 && (
        <p className="text-muted-foreground">
          {filter === "pending" ? t("storiesCaughtUp") : t("storiesNone")}
        </p>
      )}
      <StoryReview stories={stories} canDraft={canTranslate()} />
      {total[filter] > STORIES_SHOWN && (
        <p className="text-sm text-muted-foreground">
          {t("storiesNewest", { count: STORIES_SHOWN })}
        </p>
      )}
    </>
  );
}
