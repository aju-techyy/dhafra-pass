"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { safeReturnTo } from "@/lib/auth/return-to";
import { PAGES_CACHE } from "@/lib/offline/offline-pages";

const OFFERED = [
  [/^\/(en|ar)\/host$/, "showStamp"],
  [/^\/(en|ar)\/passport$/, "passport"],
  [/^\/(en|ar)\/scan$/, "collect"],
] as const;

/** Signal often comes back in steps, so it keeps looking. */
const LOOK_AGAIN_MS = 4_000;

type Choice = { href: string; label: (typeof OFFERED)[number][1] };

/** The page that was asked for again, and what this phone can open right now. */
export function OfflineChoices() {
  const t = useTranslations();
  const locale = useLocale();
  const from = safeReturnTo(useSearchParams().get("from"), `/${locale}`);
  const [choices, setChoices] = useState<Choice[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function look() {
      if (!("caches" in window)) return;
      const urls = (await (await caches.open(PAGES_CACHE)).keys()).map(
        (r) => new URL(r.url),
      );
      const mine = (u: URL) => u.pathname.startsWith(`/${locale}/`);
      const kept = [...urls.filter(mine), ...urls.filter((u) => !mine(u))];
      const found = OFFERED.flatMap(([re, label]) => {
        const url = kept.find((u) => re.test(u.pathname));
        return url ? [{ href: url.pathname + url.search, label }] : [];
      });
      if (!cancelled) setChoices(found);
    }
    look().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [locale]);

  useEffect(() => {
    let left = false;
    // "Online" only means there is a network, so ask our server first.
    async function openWhenBack() {
      if (left || !navigator.onLine) return;
      const answer = await fetch(`/${locale}/offline`, {
        method: "HEAD",
        cache: "no-store",
        signal: AbortSignal.timeout(LOOK_AGAIN_MS),
      }).catch(() => null);
      if (left || !answer?.ok) return;
      left = true;
      window.location.assign(from);
    }
    const run = () => void openWhenBack();
    const timer = window.setInterval(run, LOOK_AGAIN_MS);
    window.addEventListener("online", run);
    return () => {
      left = true;
      window.clearInterval(timer);
      window.removeEventListener("online", run);
    };
  }, [from, locale]);

  const labels = {
    showStamp: t("hostApp.showStamp"),
    passport: t("offline.openPassport"),
    collect: t("scan.title"),
  };

  return (
    <div className="flex w-full flex-col gap-3">
      <Button
        size="lg"
        className="min-h-14 text-base"
        onClick={() => window.location.assign(from)}
      >
        {t("common.tryAgain")}
      </Button>
      {choices.map((c) => (
        // A full page load, which the service worker answers from this phone.
        <a
          key={c.href}
          href={c.href}
          className={buttonVariants({
            variant: "outline",
            size: "lg",
            className: "min-h-14 text-base",
          })}
        >
          {labels[c.label]}
        </a>
      ))}
    </div>
  );
}
