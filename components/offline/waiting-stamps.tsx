"use client";

import { Clock, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { removeClaim, useQueuedClaims } from "@/lib/offline/claim-queue";
import { formatTime } from "@/lib/format";

/** Greyed place for a stamp that is still on this phone only. */
export function WaitingStampArt({ size = 128 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex items-center justify-center rounded-full border-4 border-dashed border-ink-muted text-ink-muted"
      style={{ width: size, height: size }}
    >
      <Clock style={{ width: size * 0.32, height: size * 0.32 }} />
    </span>
  );
}

/** Scans waiting for signal, and any that couldn't be added (with the reason). */
export function WaitingStamps() {
  const t = useTranslations("offline");
  const te = useTranslations("claim.errors");
  const tc = useTranslations("common");
  const locale = useLocale();
  const claims = useQueuedClaims();
  if (claims.length === 0) return null;
  const waiting = claims.filter((c) => c.status === "waiting");
  const failed = claims.filter((c) => c.status === "failed");

  return (
    <section
      aria-labelledby="waiting-heading"
      className="flex flex-col gap-3"
      data-testid="waiting-stamps"
    >
      {waiting.length > 0 && (
        <>
          <h2 id="waiting-heading" className="text-lg font-semibold">
            {t("waitingTitle")}
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {waiting.map((c) => (
              <li
                key={c.id}
                className="flex flex-col items-center gap-2 rounded-xl bg-paper p-3 ring-1 ring-border"
              >
                <WaitingStampArt size={112} />
                <span className="text-xs text-muted-foreground">
                  {t("scannedAt", { time: formatTime(c.scannedAt, locale) })}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {failed.map((c) => (
        <div
          key={c.id}
          role="alert"
          className="flex items-center gap-3 rounded-xl bg-muted p-3 text-sm"
        >
          <TriangleAlert
            className="size-5 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <p className="flex-1">
            <span className="font-semibold">
              {t("notAdded", { time: formatTime(c.scannedAt, locale) })}
            </span>{" "}
            {te((c.error ?? "unknown") as "unknown")}
          </p>
          <Button
            type="button"
            variant="ghost"
            className="min-h-touch px-3"
            onClick={() => void removeClaim(c.id)}
          >
            {tc("close")}
          </Button>
        </div>
      ))}
    </section>
  );
}
