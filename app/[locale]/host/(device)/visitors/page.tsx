import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostPage } from "@/components/host/host-page";
import { redirect } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { getManagedHosts, listVisitors } from "@/lib/data/host-device";
import { formatDay } from "@/lib/format";
import { selectHost } from "@/lib/hosts/select-host";

export default async function HostVisitorsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/visitors">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const host = selectHost(await getManagedHosts(), h);
  if (!host) return redirect({ href: "/host", locale });
  const [t, days] = await Promise.all([
    getTranslations("visitors"),
    listVisitors(host.id),
  ]);

  return (
    <HostPage host={host} locale={locale} title={t("title")} back="/host">
      {days.length === 0 ? (
        <p className="text-lg">{t("empty")}</p>
      ) : (
        days.map(({ day, isToday, names }) => (
          <section
            key={day}
            className="flex flex-col gap-2"
            data-testid="visitor-day"
          >
            <h2 className="flex items-baseline justify-between gap-3 text-lg font-semibold">
              {isToday ? t("today") : formatDay(day, locale)}
              <span className="text-sm font-medium text-muted-foreground">
                {t("count", { count: names.length })}
              </span>
            </h2>
            <ul className="flex flex-wrap gap-2">
              {names.map((name, i) => (
                <li
                  key={i}
                  className="rounded-full bg-card px-4 py-2 font-medium ring-1 ring-border"
                >
                  <bdi>{name ?? t("noName")}</bdi>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </HostPage>
  );
}
