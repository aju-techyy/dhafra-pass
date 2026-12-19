import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostPage } from "@/components/host/host-page";
import { EnquiryList, EnquiryRow } from "@/components/messages/enquiry-row";
import { LiveRefresh } from "@/components/messages/live-refresh";
import { redirect } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { getManagedHosts } from "@/lib/data/host-device";
import { listHostEnquiries } from "@/lib/data/host-messages";
import { selectHost } from "@/lib/hosts/select-host";

export default async function HostMessagesPage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/messages">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const host = selectHost(await getManagedHosts(), h);
  if (!host) return redirect({ href: "/host", locale });
  const [t, list] = await Promise.all([
    getTranslations("messages"),
    listHostEnquiries(host.id),
  ]);

  return (
    <HostPage host={host} locale={locale} title={t("title")} back="/host">
      <LiveRefresh seconds={30} />
      {list.length === 0 ? (
        <p className="text-lg">{t("hostEmpty")}</p>
      ) : (
        <EnquiryList>
          {list.map(({ enquiry, visitorName, messages }) => (
            <EnquiryRow
              key={enquiry.id}
              href={`/host/messages/${enquiry.id}?h=${host.id}`}
              name={visitorName ?? t("noName")}
              enquiry={enquiry}
              last={messages.at(-1)}
              side="host"
            />
          ))}
        </EnquiryList>
      )}
    </HostPage>
  );
}
