"use client";

import { Wifi, WifiOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { SampleBadge } from "@/components/common/badges";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import {
  buildPayload,
  computeDigits,
  formatShortId,
  msLeftInStep,
  STEP_SECONDS,
  stepAt,
} from "@/lib/crypto/stamp-code";
import { pick, type Bilingual } from "@/lib/data/types";
import {
  loadHostSecret,
  saveHostSecret,
} from "@/lib/offline/host-secret-store";
import { QrSvg } from "./qr-svg";

type Code = { step: number; url: string; digits: string };

/**
 * Full-screen live stamp code. Computed on this device every second from the
 * host secret (kept in IndexedDB), so it keeps working with no network.
 */
export function RotatingCode({
  hostId,
  shortId,
  name,
  isSample,
}: {
  hostId: string;
  shortId: string;
  name: Bilingual;
  isSample: boolean;
}) {
  const t = useTranslations("hostApp");
  const locale = useLocale();
  const [secret, setSecret] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState<Code | null>(null);
  const [msLeft, setMsLeft] = useState(STEP_SECONDS * 1000);
  const [online, setOnline] = useState(true);
  const lastStep = useRef<number | null>(null);

  // Web Crypto only exists on https/localhost.
  const [insecure, setInsecure] = useState(false);

  // 1. Secret: start from the copy on this phone so the code shows at once, with
  // or without signal, then check it against the server (only for phones that manage this host).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!window.isSecureContext || !globalThis.crypto?.subtle) {
        setInsecure(true);
        return;
      }
      const cached = await loadHostSecret(hostId).catch(() => null);
      if (cancelled) return;
      if (cached?.secret) setSecret(cached.secret);
      try {
        // Without signal this fails, and the copy on this phone is used.
        const res = await fetch(`/api/host/secret?h=${hostId}`, {
          cache: "no-store",
        });
        const body = (await res.json()) as { secret?: unknown };
        if (!res.ok || typeof body.secret !== "string")
          throw new Error("no secret");
        const { secret: fresh } = body as { secret: string };
        if (!cancelled) setSecret(fresh);
        await saveHostSecret({ hostId, shortId, secret: fresh }).catch(
          () => undefined,
        );
      } catch {
        if (!cancelled && !cached?.secret) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hostId, shortId]);

  // 2. Tick: recompute when the 30 s step changes; update the countdown.
  useEffect(() => {
    if (!secret) return;
    const key = secret;
    let cancelled = false;
    const origin = window.location.origin;
    lastStep.current = null; // a new secret needs a new code straight away

    async function tick() {
      const now = Date.now();
      setMsLeft(msLeftInStep(now));
      const step = stepAt(now);
      if (step === lastStep.current) return;
      lastStep.current = step;
      const [payload, digits] = await Promise.all([
        buildPayload(key, hostId, shortId, step),
        computeDigits(key, hostId, step),
      ]);
      if (!cancelled) setCode({ step, url: `${origin}/s/${payload}`, digits });
    }

    tick();
    const id = window.setInterval(tick, 250);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [secret, hostId, shortId]);

  // 3. Online/offline status (display only).
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // 4. Keep the screen awake while the code is shown.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    async function request() {
      try {
        if ("wakeLock" in navigator && document.visibilityState === "visible") {
          lock = await navigator.wakeLock.request("screen");
        }
      } catch {
        // Not supported or not allowed: the code still works.
      }
    }
    request();
    const onVisible = () => document.visibilityState === "visible" && request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => undefined);
    };
  }, []);

  const seconds = Math.ceil(msLeft / 1000);
  const progress = msLeft / (STEP_SECONDS * 1000);
  const R = 46;
  const circumference = 2 * Math.PI * R;

  return (
    <main className="flex min-h-dvh flex-col items-center gap-4 bg-background px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="flex w-full max-w-md items-center justify-between gap-2">
        <p
          className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground"
          role="status"
          data-testid="online-status"
        >
          {online ? (
            <Wifi className="size-4" aria-hidden="true" />
          ) : (
            <WifiOff className="size-4" aria-hidden="true" />
          )}
          {online ? t("online") : t("offlineOk")}
        </p>
        <Link
          href={`/host?h=${hostId}`}
          className={buttonVariants({
            variant: "outline",
            size: "lg",
            className: "min-h-touch px-5",
          })}
        >
          {t("done")}
        </Link>
      </div>

      <h1 className="flex flex-wrap items-center justify-center gap-2 text-center text-title font-bold">
        {pick(name, locale)}
        {isSample && <SampleBadge />}
      </h1>
      <p className="text-lg font-medium">{t("scanToCollect")}</p>

      {insecure || failed ? (
        <p role="alert" className="max-w-sm text-center text-lg font-medium">
          {insecure ? t("insecure") : t("secretError")}
        </p>
      ) : !code ? (
        <p role="status" className="py-16 text-muted-foreground">
          {t("preparing")}
        </p>
      ) : (
        <>
          <div
            className="w-full max-w-[min(88vw,58dvh)] rounded-3xl bg-white p-3 shadow-raised"
            data-testid="stamp-qr"
            data-url={code.url}
          >
            <QrSvg
              value={code.url}
              label={t("qrLabel", { name: pick(name, locale) })}
              className="w-full rounded-2xl"
            />
          </div>

          <div className="flex items-center gap-3" role="timer">
            <svg
              viewBox="0 0 100 100"
              className="size-12 -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke="var(--muted)"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke="var(--primary)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - progress)}
                style={{ transition: "stroke-dashoffset 250ms linear" }}
              />
            </svg>
            <p className="text-lg font-semibold tabular-nums">
              {t("newCodeIn", { seconds })}
            </p>
          </div>

          <p className="text-center" dir="ltr">
            <span className="sr-only">{t("codeLabel")}: </span>
            <span
              className="font-mono text-xl font-semibold tracking-widest"
              data-testid="manual-code"
            >
              {formatShortId(shortId)} {code.digits.slice(0, 3)}{" "}
              {code.digits.slice(3)}
            </span>
          </p>
        </>
      )}
    </main>
  );
}
