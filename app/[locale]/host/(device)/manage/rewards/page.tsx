import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostPage } from "@/components/host/host-page";
import { redirect } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { getManagedHosts, listRewards } from "@/lib/data/host-device";
import { selectHost } from "@/lib/hosts/select-host";
import { RewardsEditor } from "./rewards-editor";

export default async function HostRewardsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/manage/rewards">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const host = selectHost(await getManagedHosts(), h);
  if (!host) return redirect({ href: "/host", locale });
  const [t, rewards] = await Promise.all([
    getTranslations("manage.rewards"),
    listRewards(host.id),
  ]);

  return (
    <HostPage
      host={host}
      locale={locale}
      title={t("title")}
      back="/host/manage"
    >
      <RewardsEditor hostId={host.id} rewards={rewards} />
    </HostPage>
  );
}
