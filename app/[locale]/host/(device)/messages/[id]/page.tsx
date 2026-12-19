import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostPage } from "@/components/host/host-page";
import { CloseButton } from "@/components/messages/close-button";
import { LiveRefresh } from "@/components/messages/live-refresh";
import { MarkRead } from "@/components/messages/mark-read";
import { ReplyBox } from "@/components/messages/reply-box";
import { Thread } from "@/components/messages/thread";
import { redirect } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { getManagedHosts } from "@/lib/data/host-device";
import { getHostThread } from "@/lib/data/host-messages";
import { selectHost } from "@/lib/hosts/select-host";

export default async function HostThreadPage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/messages/[id]">) {
  const { locale, id } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const host = selectHost(await getManagedHosts(), h);
  if (!host) return redirect({ href: "/host", locale });
  const found = await getHostThread(host.id, id);
  if (!found) return redirect({ href: `/host/messages?h=${host.id}`, locale });
  const { enquiry, visitorName, messages } = found;
  const [t, th] = await Promise.all([
    getTranslations("messages"),
    getTranslations("hostApp"),
  ]);
  const closed = enquiry.status === "closed";

  return (
    <HostPage
      host={host}
      locale={locale}
      title={visitorName ?? t("noName")}
      back="/host/messages"
    >
      <LiveRefresh seconds={15} />
      <MarkRead
        enquiryId={enquiry.id}
        hostId={host.id}
        seenAt={enquiry.lastMessageAt}
        unread={enquiry.hostUnread}
      />
      <Thread enquiry={enquiry} messages={messages} side="host" />
      {host.status !== "approved" ? (
        <p role="status" className="rounded-xl bg-muted p-4 font-medium">
          {host.status === "pending" ? th("pending") : th("suspended")}
        </p>
      ) : closed ? (
        <p role="status" className="rounded-xl bg-muted p-4 font-medium">
          {t("closedByYou")}
        </p>
      ) : (
        <ReplyBox enquiryId={enquiry.id} hostId={host.id} />
      )}
      <CloseButton enquiryId={enquiry.id} hostId={host.id} closed={closed} />
    </HostPage>
  );
}
