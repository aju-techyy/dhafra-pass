import { ChevronRight } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostAvatar } from "@/components/common/avatar";
import { SampleBadge, YoungBadge } from "@/components/common/badges";
import { buttonVariants } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { pick } from "@/lib/data/types";
import { getMyStamps, peopleMet } from "@/lib/data/visitor";
import { formatDay } from "@/lib/format";

export default async function PeoplePage({
  params,
}: PageProps<"/[locale]/people">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });

  const [t, tp] = await Promise.all([
    getTranslations("people"),
    getTranslations("passport"),
  ]);
  const people = peopleMet(await getMyStamps(viewer.userId));

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-title font-bold">{t("title")}</h1>
      {people.length === 0 ? (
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
            {tp("collect")}
          </Link>
        </section>
      ) : (
        <ul
          className="flex flex-col divide-y rounded-2xl bg-card ring-1 ring-border"
          data-testid="people-list"
        >
          {people.map(({ host, lastDay }) => (
            <li key={host.id}>
              <Link
                href={`/people/${host.slug}`}
                className="flex min-h-touch items-center gap-3 p-4 transition-colors hover:bg-muted/50"
              >
                <HostAvatar name={pick(host.name, locale)} size={48} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-2 font-semibold">
                    {pick(host.name, locale)}
                    {host.isSample && <SampleBadge />}
                    {host.isYoung && <YoungBadge />}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {pick(host.town.name, locale)} ·{" "}
                    {t("lastMet", { date: formatDay(lastDay, locale) })}
                  </span>
                </span>
                <ChevronRight
                  className="size-5 text-muted-foreground rtl:rotate-180"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
