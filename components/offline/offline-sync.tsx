"use client";

import { CloudOff, RefreshCw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { StampMoment } from "@/components/stamp/stamp-moment";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useQueuedClaims } from "@/lib/offline/claim-queue";
import { keepPagesOffline } from "@/lib/offline/page-cache";
import { useOnline } from "@/lib/offline/use-online";
import type { ClaimDone } from "@/lib/stamps/claim-outcome";
import { syncQueuedClaims } from "@/lib/stamps/submit-claim";

const RETRY_MS = 20_000;

/**
 * On every visitor page: sends scans made without signal as soon as there is
 * some, then celebrates each stamp. Also keeps the passport and scan pages on
 * the phone so they open offline.
 */
export function OfflineSync() {
  const t = useTranslations("offline");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const online = useOnline();
  const waiting = useQueuedClaims().filter(
    (c) => c.status === "waiting",
  ).length;
  const [synced, setSynced] = useState<ClaimDone[]>([]);

  const sync = useCallback(async () => {
    const done = await syncQueuedClaims();
    if (done.length === 0) return;
    setSynced((list) => [...list, ...done]);
    router.refresh();
  }, [router]);

  useEffect(() => {
    if (waiting === 0 || !online) return;
    const now = window.setTimeout(sync, 0);
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    const timer = window.setInterval(sync, RETRY_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(now);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [waiting, online, sync]);

  useEffect(() => {
    const keep = () =>
      void keepPagesOffline([`/${locale}/passport`, `/${locale}/scan`])
        .then(async (kept) => {
          if (!kept) return;
          // The scanner loads on demand: fetch it now so it works offline too.
          const { default: QrScanner } = await import("qr-scanner");
          const engine = await QrScanner.createQrEngine();
          if (engine instanceof Worker) engine.terminate();
        })
        .catch(() => undefined);
    // After the page has settled, so it never competes with what's on screen.
    const timer = window.setTimeout(keep, 2_500);
    return () => window.clearTimeout(timer);
  }, [locale]);

  // Never interrupt a scan in progress; the moment shows on the next page.
  const collecting = /^\/(scan|s)(\/|$)/.test(pathname);
  const next = collecting ? undefined : synced[0];

  return (
    <>
      {(!online || waiting > 0) && (
        <p
          role="status"
          data-testid="offline-status"
          className="flex items-center justify-center gap-2 bg-muted px-4 py-2 text-center text-sm font-medium"
        >
          {online ? (
            <RefreshCw className="size-4 shrink-0" aria-hidden="true" />
          ) : (
            <CloudOff className="size-4 shrink-0" aria-hidden="true" />
          )}
          {!online && t("offline")}
          {!online && waiting > 0 && " · "}
          {waiting > 0 && t("waiting", { count: waiting })}
        </p>
      )}
      {next && (
        <StampMoment
          key={next.stamp.id}
          {...next}
          synced
          onContinue={() => setSynced((list) => list.slice(1))}
        />
      )}
    </>
  );
}
