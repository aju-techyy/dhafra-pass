import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostAvatar } from "@/components/common/avatar";
import { SampleBadge, YoungBadge } from "@/components/common/badges";
import { PeopleTabs } from "@/components/network/people-tabs";
import { buttonVariants } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { getFollowedHosts, hostsWithOfferings } from "@/lib/data/network";
import { pick, type HostSummary } from "@/lib/data/types";
import { getMyStamps, peopleMet } from "@/lib/data/visitor";
import { formatDay } from "@/lib/format";

export default async function PeoplePage({
  params,
}: PageProps<"/[locale]/people">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });

  const [t, tp, td, stamps, following] = await Promise.all([
    getTranslations("people"),
    getTranslations("passport"),
    getTranslations("discover"),
    getMyStamps(viewer.userId),
    getFollowedHosts(viewer.userId),
  ]);
  const people = peopleMet(stamps);
  const lastDay = new Map(people.map((p) => [p.host.id, p.lastDay]));
  const followed = new Set(following.map((h) => h.id));
  // Each person is listed once: under "Following" if the visitor follows them.
  const met = people.map((p) => p.host).filter((h) => !followed.has(h.id));
  const offering = await hostsWithOfferings(
    [...following, ...met].map((h) => h.id),
  );

  const row = (host: HostSummary) => {
    const day = lastDay.get(host.id);
    return (
      <PersonRow
        key={host.id}
        host={host}
        locale={locale}
        when={
          day ? t("lastMet", { date: formatDay(day, locale) }) : t("notMet")
        }
        hasOfferings={offering.has(host.id)}
      />
    );
  };
  const listClass =
    "flex flex-col divide-y rounded-2xl bg-card ring-1 ring-border";

  return (
    <div className="flex flex-col gap-5">
      <PeopleTabs />
      <h1 className="text-title font-bold">{t("title")}</h1>
      {following.length > 0 && (
        <section
          aria-labelledby="following-heading"
          className="flex flex-col gap-3"
        >
          <h2 id="following-heading" className="text-lg font-semibold">
            {t("following")}
          </h2>
          <ul className={listClass} data-testid="following-list">
            {following.map(row)}
          </ul>
        </section>
      )}
      {met.length > 0 && (
        <section aria-labelledby="met-heading" className="flex flex-col gap-3">
          <h2 id="met-heading" className="text-lg font-semibold">
            {t("met")}
          </h2>
          <ul className={listClass} data-testid="people-list">
            {met.map(row)}
          </ul>
        </section>
      )}
      {people.length === 0 && (
        <section className="flex flex-col items-center gap-4 rounded-2xl border border-dashed p-8 text-center">
          <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
          <p className="text-muted-foreground">{t("emptyBody")}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/scan"
              className={buttonVariants({
                size: "lg",
                className: "min-h-12 px-6",
              })}
            >
              {tp("collect")}
            </Link>
            <Link
              href="/discover"
              className={buttonVariants({
                variant: "outline",
                size: "lg",
                className: "min-h-12 px-6",
              })}
            >
              {td("seeEveryone")}
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

async function PersonRow({
  host,
  locale,
  when,
  hasOfferings,
}: {
  host: HostSummary;
  locale: string;
  when: string;
  hasOfferings: boolean;
}) {
  const t = await getTranslations("people");
  const name = pick(host.name, locale);
  const quick = buttonVariants({
    variant: "outline",
    size: "lg",
    className: "min-h-touch px-4",
  });
  return (
    <li className="flex flex-col gap-3 p-4" data-testid="person">
      <Link
        href={`/people/${host.slug}`}
        className="flex min-h-touch items-center gap-3"
      >
        <HostAvatar name={name} size={48} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2 font-semibold">
            {name}
            {host.isSample && <SampleBadge />}
            {host.isYoung && <YoungBadge />}
          </span>
          <span className="text-sm text-muted-foreground">
            {pick(host.town.name, locale)} · {when}
          </span>
        </span>
      </Link>
      <div className="flex flex-wrap gap-2">
        {hasOfferings && (
          <Link
            href={`/people/${host.slug}#offerings`}
            aria-label={t("offeringsOf", { name })}
            className={quick}
          >
            {t("offerings")}
          </Link>
        )}
        <Link
          href={`/people/${host.slug}/ask`}
          aria-label={t("askName", { name })}
          className={quick}
        >
          {t("ask")}
        </Link>
      </div>
    </li>
  );
}
