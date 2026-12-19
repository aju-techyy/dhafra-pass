import { useLocale, useTranslations } from "next-intl";
import type { Enquiry, ThreadMessage } from "@/lib/data/enquiries";
import { pick } from "@/lib/data/types";
import { formatDay, formatDayTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { StatusPill } from "./enquiry-row";

/** What was asked for, then the messages, oldest first. */
export function Thread({
  enquiry,
  messages,
  side,
}: {
  enquiry: Enquiry;
  messages: ThreadMessage[];
  side: "visitor" | "host";
}) {
  const t = useTranslations("messages");
  const locale = useLocale();
  return (
    <div className="flex flex-col gap-4">
      <section
        className="flex flex-col gap-2 rounded-2xl bg-paper p-4 ring-1 ring-border"
        data-testid="enquiry-details"
      >
        <h2 className="flex flex-wrap items-center gap-2 font-semibold">
          {t(`kind.${enquiry.kind}`)}
          <StatusPill status={enquiry.status} side={side} />
        </h2>
        {enquiry.offering && <p>{pick(enquiry.offering, locale)}</p>}
        {enquiry.kind === "booking" && (
          <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            {enquiry.preferredDate && (
              <div>
                <dt className="text-muted-foreground">{t("day")}</dt>
                <dd className="font-semibold">
                  {formatDay(enquiry.preferredDate, locale)}
                </dd>
              </div>
            )}
            {enquiry.partySize !== null && (
              <div>
                <dt className="text-muted-foreground">{t("party")}</dt>
                <dd className="font-semibold">{enquiry.partySize}</dd>
              </div>
            )}
          </dl>
        )}
      </section>

      {messages.length > 0 && (
        <ol className="flex flex-col gap-3" data-testid="thread">
          {messages.map((m) => {
            const mine = m.fromHost === (side === "host");
            return (
              <li
                key={m.id}
                className={cn(
                  "flex max-w-[85%] flex-col gap-1 rounded-2xl px-4 py-2.5",
                  mine
                    ? "self-end bg-primary text-primary-foreground"
                    : "self-start bg-card ring-1 ring-border",
                )}
                data-testid={mine ? "message-mine" : "message-theirs"}
              >
                {mine && <span className="sr-only">{t("you")}</span>}
                <p dir="auto" className="break-words whitespace-pre-wrap">
                  {m.body}
                </p>
                <time dateTime={m.at} className="text-xs opacity-80">
                  {formatDayTime(Date.parse(m.at), locale)}
                </time>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
