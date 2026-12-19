import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { SampleBadge } from "@/components/common/badges";
import { Link } from "@/i18n/navigation";
import type { Enquiry, ThreadMessage } from "@/lib/data/enquiries";
import { pick } from "@/lib/data/types";
import { formatDayTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function StatusPill({
  status,
  side,
}: {
  status: Enquiry["status"];
  side: "visitor" | "host";
}) {
  const t = useTranslations("messages");
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold",
        status === "closed"
          ? "bg-muted text-muted-foreground"
          : "bg-accent text-accent-foreground",
      )}
      data-testid="enquiry-status"
    >
      {t(`status.${side}.${status}`)}
    </span>
  );
}

/** One conversation in a list: who, what about, and the latest message. */
export function EnquiryRow({
  href,
  name,
  isSample,
  enquiry,
  last,
  side,
}: {
  href: string;
  name: string;
  isSample?: boolean;
  enquiry: Enquiry;
  last: ThreadMessage | undefined;
  side: "visitor" | "host";
}) {
  const t = useTranslations("messages");
  const locale = useLocale();
  const unread = side === "host" ? enquiry.hostUnread : enquiry.visitorUnread;
  const mine = last && last.fromHost === (side === "host");
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 p-4 transition-colors hover:bg-muted/50"
        data-testid="enquiry"
        data-unread={unread}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold">
            {unread && (
              <span className="size-2.5 shrink-0 rounded-full bg-ink">
                <span className="sr-only">{t("new")}</span>
              </span>
            )}
            <bdi>{name}</bdi>
            {isSample && <SampleBadge />}
            <StatusPill status={enquiry.status} side={side} />
          </span>
          <span className="text-sm text-muted-foreground">
            {[
              t(`kind.${enquiry.kind}`),
              enquiry.offering && pick(enquiry.offering, locale),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          {last && (
            <span
              className={cn("line-clamp-1 text-sm", unread && "font-semibold")}
            >
              {mine && `${t("you")}: `}
              <bdi>{last.body}</bdi>
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            {formatDayTime(Date.parse(enquiry.lastMessageAt), locale)}
          </span>
        </span>
        <ChevronRight
          className="size-5 shrink-0 text-muted-foreground rtl:rotate-180"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

export function EnquiryList({ children }: { children: React.ReactNode }) {
  return (
    <ul className="flex flex-col divide-y rounded-2xl bg-card ring-1 ring-border">
      {children}
    </ul>
  );
}
