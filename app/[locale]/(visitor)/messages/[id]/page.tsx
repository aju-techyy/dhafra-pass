import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SampleBadge } from "@/components/common/badges";
import { LiveRefresh } from "@/components/messages/live-refresh";
import { MarkRead } from "@/components/messages/mark-read";
import { ReplyBox } from "@/components/messages/reply-box";
import { Thread } from "@/components/messages/thread";
import { KeepPrompt } from "@/components/passport/keep-prompt";
import { buttonVariants } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { getMyThread } from "@/lib/data/network";
import { pick } from "@/lib/data/types";

export default async function ThreadPage({
  params,
}: PageProps<"/[locale]/messages/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });
  if (viewer.role === "host")
    return redirect({ href: "/host/messages", locale });

  const found = await getMyThread(viewer.userId, id);
  if (!found) notFound();
  const { enquiry, host, messages } = found;
  const [t, tc] = await Promise.all([
    getTranslations("messages"),
    getTranslations("common"),
  ]);
  const name = host ? pick(host.name, locale) : t("pausedHost");

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <LiveRefresh seconds={15} />
      <MarkRead
        enquiryId={enquiry.id}
        seenAt={enquiry.lastMessageAt}
        unread={enquiry.visitorUnread}
      />
      <header className="flex flex-col gap-1">
        <Link
          href="/messages"
          className="inline-flex min-h-touch items-center gap-1 self-start pe-3 text-sm font-medium text-muted-foreground"
        >
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          {tc("back")}
        </Link>
        <h1 className="flex flex-wrap items-center gap-2 text-title font-bold">
          {host ? (
            <Link
              href={`/people/${host.slug}`}
              className="inline-flex min-h-touch items-center underline-offset-4 hover:underline"
            >
              {name}
            </Link>
          ) : (
            name
          )}
          {host?.isSample && <SampleBadge />}
        </h1>
      </header>

      <Thread enquiry={enquiry} messages={messages} side="visitor" />

      {!host ? (
        <p role="status" className="rounded-xl bg-muted p-4 font-medium">
          {t("paused")}
        </p>
      ) : enquiry.status === "closed" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted p-4">
          <p role="status" className="font-medium">
            {t("closedByHost", { name })}
          </p>
          <Link
            href={`/people/${host.slug}/ask`}
            className={buttonVariants({
              variant: "outline",
              size: "lg",
              className: "min-h-touch px-4",
            })}
          >
            {t("askAgain")}
          </Link>
        </div>
      ) : (
        <ReplyBox enquiryId={enquiry.id} />
      )}
      <KeepPrompt viewer={viewer} />
    </div>
  );
}
