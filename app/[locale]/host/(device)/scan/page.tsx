import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostPage } from "@/components/host/host-page";
import { redirect } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { getManagedHosts } from "@/lib/data/host-device";
import { selectHost } from "@/lib/hosts/select-host";
import { VisitorScan } from "./visitor-scan";

export default async function HostScanPage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/scan">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const host = selectHost(await getManagedHosts(), h);
  if (!host || host.status !== "approved")
    return redirect({ href: "/host", locale });
  const t = await getTranslations("visitorScan");

  return (
    <HostPage host={host} locale={locale} title={t("title")} back="/host">
      <VisitorScan hostId={host.id} />
    </HostPage>
  );
}
