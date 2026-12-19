import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostPage } from "@/components/host/host-page";
import { redirect } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { getManagedHosts, listOfferings } from "@/lib/data/host-device";
import { selectHost } from "@/lib/hosts/select-host";
import { OfferingsEditor } from "./offerings-editor";

export default async function HostOfferingsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/manage/offerings">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const host = selectHost(await getManagedHosts(), h);
  if (!host) return redirect({ href: "/host", locale });
  const [t, offerings] = await Promise.all([
    getTranslations("manage.offerings"),
    listOfferings(host.id),
  ]);

  return (
    <HostPage
      host={host}
      locale={locale}
      title={t("title")}
      back="/host/manage"
    >
      <OfferingsEditor hostId={host.id} offerings={offerings} />
    </HostPage>
  );
}
