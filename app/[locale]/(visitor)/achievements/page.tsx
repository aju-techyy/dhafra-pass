import { getTranslations, setRequestLocale } from "next-intl/server";
import { AchievementBadge } from "@/components/progress/badges";
import { ProgressTabs } from "@/components/progress/progress-tabs";
import { redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { getMyProgress } from "@/lib/data/progress";
import { pick } from "@/lib/data/types";
import { getMyStamps } from "@/lib/data/visitor";
import { formatDay } from "@/lib/format";
import { dubaiDay } from "@/lib/time/dubai";
import { cn } from "@/lib/utils";

export default async function AchievementsPage({
  params,
}: PageProps<"/[locale]/achievements">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });
  if (viewer.role === "host") return redirect({ href: "/host", locale });

  const t = await getTranslations("achievements");
  const { achievements } = await getMyProgress(
    viewer.userId,
    await getMyStamps(viewer.userId),
  );
  const earned = achievements.filter((a) => a.done).length;
  const sorted = [...achievements].sort(
    (a, b) => Number(b.done) - Number(a.done),
  );

  return (
    <div className="flex flex-col gap-5">
      <ProgressTabs />
      {sorted.length === 0 ? (
        <p role="status" className="text-muted-foreground">
          {t("unavailable")}
        </p>
      ) : (
        <>
          <h1 className="text-title font-bold">
            {t("title", { earned, total: achievements.length })}
          </h1>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {sorted.map((a) => (
              <li
                key={a.slug}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-2xl p-4 text-center ring-1 ring-border",
                  a.done ? "bg-paper shadow-card" : "bg-card",
                )}
                data-testid={`achievement-${a.slug}`}
                data-done={a.done}
              >
                <AchievementBadge icon={a.icon} earned={a.done} size={76} />
                <h2 className="font-semibold">{pick(a.name, locale)}</h2>
                <p className="text-sm text-muted-foreground">
                  {pick(a.description, locale)}
                </p>
                <p className="mt-auto text-sm font-medium">
                  {!a.done
                    ? t("progress", { current: a.current, target: a.target })
                    : a.earnedAt
                      ? t("earnedOn", {
                          date: formatDay(
                            dubaiDay(Date.parse(a.earnedAt)),
                            locale,
                          ),
                        })
                      : t("earned")}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
