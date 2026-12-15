"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { SampleBadge } from "@/components/common/badges";
import { Stamp } from "@/components/stamp/stamp";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Link } from "@/i18n/navigation";
import { pick, type StampView } from "@/lib/data/types";
import { formatDay } from "@/lib/format";

export function StampGrid({ stamps }: { stamps: StampView[] }) {
  const t = useTranslations("passport");
  const locale = useLocale();
  const [open, setOpen] = useState<StampView | null>(null);

  return (
    <>
      <ul
        className="grid grid-cols-2 gap-3 sm:grid-cols-3"
        data-testid="stamp-grid"
      >
        {stamps.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => setOpen(s)}
              className="flex w-full flex-col items-center gap-1 rounded-xl bg-paper p-3 ring-1 ring-border transition-shadow hover:shadow-card"
            >
              <Stamp
                host={s.host}
                day={s.stampDay}
                event={s.event}
                size={128}
              />
              <span className="line-clamp-1 text-sm font-semibold">
                {pick(s.host.name, locale)}
              </span>
              <span className="text-xs text-muted-foreground">
                {formatDay(s.stampDay, locale)}
              </span>
              {s.host.isSample && <SampleBadge />}
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        {open && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {pick(open.host.name, locale)}
                {open.host.isSample && <SampleBadge />}
              </DialogTitle>
              <DialogDescription>
                {t("metOn", { date: formatDay(open.stampDay, locale) })} ·{" "}
                {pick(open.host.town.name, locale)}
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-center">
              <Stamp
                host={open.host}
                day={open.stampDay}
                event={open.event}
                size={260}
                label={`${open.host.name.en} · ${open.host.name.ar}`}
              />
            </div>
            <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
              {open.event && (
                <li>
                  {t("eventEdition", { event: pick(open.event.name, locale) })}
                </li>
              )}
              {open.verification === "offline" && <li>{t("syncedLater")}</li>}
            </ul>
            <Link
              href={`/people/${open.host.slug}`}
              className={buttonVariants({ size: "lg", className: "min-h-12" })}
            >
              {t("viewHost", { name: pick(open.host.name, locale) })}
            </Link>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
