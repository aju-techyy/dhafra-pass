import { ScanLine } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { getMyStamps, passportStats } from "@/lib/data/visitor";
import { NamePrompt } from "@/components/passport/name-prompt";
import { StampGrid } from "@/components/passport/stamp-grid";

export default async function PassportPage({
  params,
}: PageProps<"/[locale]/passport">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });
  if (viewer.role === "host") return redirect({ href: "/host", locale });

  const [t, tl] = await Promise.all([
    getTranslations("passport"),
    getTranslations("levels"),
  ]);
  const stamps = await getMyStamps(viewer.userId);
  const stats = passportStats(stamps);

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-labelledby="passport-title"
        className="rounded-2xl bg-paper p-5 shadow-card ring-1 ring-border"
      >
        <p className="text-sm font-medium text-muted-foreground">
          {stats.level ? tl(stats.level) : tl("none")}
        </p>
        <h1 id="passport-title" className="mt-1 text-title font-bold">
          {viewer.displayName
            ? t("title", { name: viewer.displayName })
            : t("titleNoName")}
        </h1>
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div>
            <dt className="sr-only">{t("stampsHeading")}</dt>
            <dd className="font-semibold">
              {t("peopleMet", { count: stats.peopleMet })}
            </dd>
          </div>
          {stats.towns > 0 && (
            <div>
              <dd className="font-semibold">
                {t("towns", { count: stats.towns })}
              </dd>
            </div>
          )}
        </dl>
        {stats.next && stats.peopleMet > 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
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
        )}
        {!stats.next && <p className="mt-3 text-sm font-medium">{t("top")}</p>}
      </section>

      {!viewer.displayName && <NamePrompt />}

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
    </div>
  );
}
