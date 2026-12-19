import { ScanLine } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { WaitingStamps } from "@/components/offline/waiting-stamps";
import { NamePrompt } from "@/components/passport/name-prompt";
import { StampGrid } from "@/components/passport/stamp-grid";
import { AchievementBadge } from "@/components/progress/badges";
import { CollectionCard } from "@/components/progress/collection-card";
import { buttonVariants } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { canKeepPassport } from "@/lib/auth/keep-options";
import { getViewer } from "@/lib/auth/viewer";
import { getMyProgress } from "@/lib/data/progress";
import { pick } from "@/lib/data/types";
import { getMyStamps, passportStats } from "@/lib/data/visitor";

export default async function PassportPage({
  params,
}: PageProps<"/[locale]/passport">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });
  if (viewer.role === "host") return redirect({ href: "/host", locale });

  const [t, tl, tk, stamps] = await Promise.all([
    getTranslations("passport"),
    getTranslations("levels"),
    getTranslations("keep"),
    getMyStamps(viewer.userId),
  ]);
  const stats = passportStats(stamps);
  const { totalTowns, collections, achievements } = await getMyProgress(
    viewer.userId,
    stamps,
  );
  const earned = achievements.filter((a) => a.done);
  const almost = collections
    .filter((c) => !c.done && c.current > 0 && c.eventDates?.state !== "ended")
    .sort((a, b) => a.target - a.current - (b.target - b.current))
    .slice(0, 2);

  const tiles = (
    [
      ["/people", t("statTowns"), stats.towns, totalTowns],
      [
        "/collections",
        t("statCollections"),
        collections.filter((c) => c.done).length,
        collections.length,
      ],
      [
        "/achievements",
        t("statAchievements"),
        earned.length,
        achievements.length,
      ],
    ] as const
  ).filter(([, , , total]) => total > 0);

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-labelledby="passport-title"
        className="flex flex-col gap-4 overflow-hidden rounded-2xl bg-paper p-5 shadow-card ring-1 ring-border"
      >
        <div className="sadu-band -mx-5 -mt-5 h-3" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            {stats.level ? tl(stats.level) : tl("none")}
          </p>
          <h1 id="passport-title" className="mt-1 text-title font-bold">
            {viewer.displayName
              ? t("title", { name: viewer.displayName })
              : t("titleNoName")}
          </h1>
          <p className="mt-1 font-semibold">
            {t("peopleMet", { count: stats.peopleMet })}
          </p>
          {stats.eventsAttended > 0 && (
            <p className="text-sm font-medium">
              {t("events", { count: stats.eventsAttended })}
            </p>
          )}
        </div>

        {stats.next && stats.peopleMet > 0 && (
          <div className="flex flex-col gap-1.5">
            {stats.next.hostsNeeded > 0 && (
              <LevelBar
                label={t("levelProgress")}
                value={stats.peopleMet}
                max={stats.peopleMet + stats.next.hostsNeeded}
              />
            )}
            <p className="text-sm text-muted-foreground">
              {stats.next.hostsNeeded > 0
                ? t("next", {
                    count: stats.next.hostsNeeded,
                    level: tl(stats.next.next),
                  })
                : t("nextEvents", {
                    count: stats.next.eventsNeeded,
                    level: tl(stats.next.next),
                  })}
            </p>
          </div>
        )}
        {!stats.next && <p className="text-sm font-medium">{t("top")}</p>}

        {tiles.length > 0 && (
          <ul className="grid grid-cols-3 gap-2" data-testid="passport-stats">
            {tiles.map(([href, label, count, total]) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex min-h-touch flex-col items-center rounded-xl bg-background/70 px-1 py-2 text-center ring-1 ring-border transition-shadow hover:shadow-card"
                >
                  <span className="font-bold tabular-nums">
                    {t("ofTotal", { count, total })}
                  </span>
                  <span className="text-xs text-muted-foreground">{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!viewer.displayName && <NamePrompt />}

      <WaitingStamps />

      {almost.length > 0 && (
        <section
          aria-labelledby="almost-heading"
          className="flex flex-col gap-3"
        >
          <SectionHeading
            id="almost-heading"
            title={t("almostThere")}
            href="/collections"
            link={t("seeAll")}
          />
          <ul className="flex flex-col gap-3">
            {almost.map((c) => (
              <CollectionCard key={c.slug} collection={c} heading="h3" />
            ))}
          </ul>
        </section>
      )}

      {earned.length > 0 && (
        <section
          aria-labelledby="earned-heading"
          className="flex flex-col gap-3"
        >
          <SectionHeading
            id="earned-heading"
            title={t("earnedHeading")}
            href="/achievements"
            link={t("seeAll")}
          />
          <ul className="flex flex-wrap gap-4">
            {earned.map((a) => (
              <li
                key={a.slug}
                className="flex w-20 flex-col items-center gap-1 text-center text-xs font-medium"
              >
                <AchievementBadge icon={a.icon} earned size={60} />
                {pick(a.name, locale)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {stamps.length === 0 ? (
        <section className="flex flex-col items-center gap-4 rounded-2xl border border-dashed p-8 text-center">
          <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
          <p className="text-muted-foreground">{t("emptyBody")}</p>
          <Link
            href="/scan"
            className={buttonVariants({
              size: "lg",
              className: "min-h-12 px-6",
            })}
          >
            <ScanLine aria-hidden="true" />
            {t("collect")}
          </Link>
          <Link
            href="/discover"
            className="inline-flex min-h-touch items-center font-medium underline underline-offset-4"
          >
            {t("discover")}
          </Link>
        </section>
      ) : (
        <section
          aria-labelledby="stamps-heading"
          className="flex flex-col gap-3"
        >
          <h2 id="stamps-heading" className="text-lg font-semibold">
            {t("stampsHeading")}
          </h2>
          <StampGrid stamps={stamps} />
        </section>
      )}

      {viewer.isAnonymous && stamps.length > 0 && canKeepPassport && (
        <Link
          href="/me#keep"
          className="flex min-h-touch flex-col gap-0.5 rounded-2xl bg-card p-4 ring-1 ring-border"
        >
          <span className="font-semibold">{tk("title")}</span>
          <span className="text-sm text-muted-foreground">{tk("body")}</span>
        </Link>
      )}
    </div>
  );
}

function LevelBar({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-2.5 overflow-hidden rounded-full bg-muted"
    >
      <div
        className="h-full rounded-full bg-ink"
        style={{ width: `${(value / max) * 100}%` }}
      />
    </div>
  );
}

function SectionHeading({
  id,
  title,
  href,
  link,
}: {
  id: string;
  title: string;
  href: "/collections" | "/achievements";
  link: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      <Link
        href={href}
        className="inline-flex min-h-touch min-w-touch items-center justify-end text-sm font-medium underline underline-offset-4"
      >
        {link}
      </Link>
    </div>
  );
}
