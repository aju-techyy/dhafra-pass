import { getTranslations, setRequestLocale } from "next-intl/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { getOverview } from "@/lib/data/admin";

export default async function AdminOverviewPage({
  params,
}: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  const t = await getTranslations("admin");
  const o = await getOverview();

  const stats = [
    { label: t("statApprovedHosts"), value: o.approvedHosts },
    { label: t("statPendingHosts"), value: o.pendingHosts },
    { label: t("statStories"), value: o.storiesToReview },
    { label: t("statVisitors"), value: o.visitors },
    { label: t("statStampsToday"), value: o.stampsToday },
    { label: t("statStampsTotal"), value: o.stampsTotal },
  ];

  return (
    <>
      <h1 className="text-title font-bold">{t("overviewTitle")}</h1>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((s) => (
          <div
            key={s.label}
            className="rounded-2xl bg-card p-4 ring-1 ring-border"
          >
            <dt className="text-sm text-muted-foreground">{s.label}</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
