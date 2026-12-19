"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { SampleBadge } from "@/components/common/badges";
import { StoryContent } from "@/components/stories/story-content";
import { StoryStatus } from "@/components/stories/story-status";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { reviewStory } from "@/lib/actions/admin-hosts";
import { attempt } from "@/lib/attempt";
import { pick, type ReviewStory } from "@/lib/data/types";
import { formatDay } from "@/lib/format";

/** Listen, read, then publish or reject. Visitors only ever get published ones. */
export function StoryReview({ stories }: { stories: ReviewStory[] }) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function review(storyId: string, status: "published" | "rejected") {
    startTransition(async () => {
      const result = await attempt(() => reviewStory({ storyId, status }));
      if (result.ok) {
        toast.success(t("storySaved"));
        router.refresh();
      } else {
        toast.error(tc("tryAgain"));
      }
    });
  }

  return (
    <section className="flex max-w-2xl flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("storiesTitle")}</h2>
      {stories.length === 0 && (
        <p className="text-muted-foreground">{t("storiesNone")}</p>
      )}
      <ul className="flex flex-col gap-3">
        {stories.map((s) => (
          <li
            key={s.id}
            className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border"
            data-testid="review-story"
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">{pick(s.title, locale)}</h3>
              <StoryStatus status={s.status} />
              {s.isSample && <SampleBadge />}
              <span className="text-sm text-muted-foreground">
                {formatDay(s.day, locale)}
              </span>
            </div>
            <StoryContent story={s} />
            <div className="flex gap-2">
              {s.status !== "published" && (
                <Button
                  size="lg"
                  className="min-h-touch px-5"
                  disabled={pending}
                  onClick={() => review(s.id, "published")}
                >
                  {t("publish")}
                </Button>
              )}
              {s.status !== "rejected" && (
                <Button
                  size="lg"
                  variant="outline"
                  className="min-h-touch px-5"
                  disabled={pending}
                  onClick={() => review(s.id, "rejected")}
                >
                  {t("reject")}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
