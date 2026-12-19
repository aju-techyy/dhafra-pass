import { useLocale, useTranslations } from "next-intl";
import type { CollectionProgress } from "@/lib/data/progress";
import { pick } from "@/lib/data/types";
import { formatDay } from "@/lib/format";
import { dubaiDay } from "@/lib/time/dubai";
import { cn } from "@/lib/utils";
import { CollectionBadge, ProgressSlots } from "./badges";

export function CollectionCard({
  collection: c,
}: {
  collection: CollectionProgress;
}) {
  const t = useTranslations("collections");
  const locale = useLocale();
  const name = pick(c.name, locale);

  return (
    <li
      className={cn(
        "flex gap-4 rounded-2xl p-4 ring-1 ring-border",
        c.done ? "bg-paper shadow-card" : "bg-card",
      )}
      data-testid={`collection-${c.slug}`}
      data-done={c.done}
    >
      <CollectionBadge icon={c.icon} colorToken={c.colorToken} done={c.done} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <h3 className="font-semibold">{name}</h3>
          <p className="text-sm text-muted-foreground">
            {pick(c.description, locale)}
          </p>
        </div>
        <ProgressSlots
          current={c.current}
          target={c.target}
          colorToken={c.colorToken}
          label={name}
        />
        <p className="flex flex-wrap gap-x-3 text-sm font-medium">
          <span>
            {!c.done
              ? t("progress", { current: c.current, target: c.target })
              : c.completedAt
                ? t("completedOn", {
                    date: formatDay(
                      dubaiDay(Date.parse(c.completedAt)),
                      locale,
                    ),
                  })
                : t("complete")}
          </span>
          {c.eventDates && !c.done && (
            <span className="text-muted-foreground">
              {t(`event.${c.eventDates.state}`, {
                date: formatDay(c.eventDates.day, locale),
              })}
            </span>
          )}
        </p>
      </div>
    </li>
  );
}
