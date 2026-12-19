"use client";

import { ArrowLeft, Copy, ExternalLink } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { SampleBadge } from "@/components/common/badges";
import { QrSvg } from "@/components/qr/qr-svg";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { formatShortId } from "@/lib/crypto/stamp-code";
import { pick, type HostSummary } from "@/lib/data/types";
import { warmUpClaims } from "@/lib/stamps/warm-up";
import { fetchTryCode, useTryCode } from "@/lib/try/use-try-code";

/**
 * Two steps, so the two QR codes are never on screen together: first the one
 * that opens the app, then the host's live stamp code.
 */
export function TryView({ host }: { host: HostSummary }) {
  const t = useTranslations("try");
  const locale = useLocale();
  const [ready, setReady] = useState(false);
  const name = pick(host.name, locale);

  useEffect(warmUpClaims, []);

  return (
    <>
      <div className="flex flex-col items-center gap-1">
        <h1 className="flex flex-wrap items-center justify-center gap-2 text-title font-bold">
          {t(ready ? "codeTitle" : "title", { name })}
          <SampleBadge />
        </h1>
        <p className="text-muted-foreground">{pick(host.town.name, locale)}</p>
      </div>
      {ready ? (
        <StampStep name={name} onBack={() => setReady(false)} />
      ) : (
        <OpenStep name={name} onReady={() => setReady(true)} />
      )}
    </>
  );
}

const qrBox =
  "w-full max-w-[min(78vw,42dvh)] min-w-52 rounded-3xl bg-white p-3 shadow-raised";

function OpenStep({ name, onReady }: { name: string; onReady: () => void }) {
  const t = useTranslations("try");
  const tc = useTranslations("common");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const origin = useSyncExternalStore(
    () => () => undefined,
    () => window.location.origin,
    () => "",
  );

  /** For someone whose phone IS this screen: the link in the host's QR code. */
  async function collectHere() {
    setBusy(true);
    try {
      const { payload } = await fetchTryCode();
      router.push(`/s/${payload}`);
    } catch {
      toast.error(tc("failed"));
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        size="lg"
        className="min-h-14 w-full px-6 text-base sm:hidden"
        disabled={busy}
        onClick={() => void collectHere()}
      >
        {t("collectHere")}
      </Button>
      <p className="text-lg font-medium">{t("openOnPhone")}</p>
      {/* No language in the link: the phone opens it in its own. */}
      <div
        className={qrBox}
        data-testid="open-qr"
        data-url={origin && `${origin}/start`}
      >
        {origin && <QrSvg value={`${origin}/start`} label={t("openQrLabel")} />}
      </div>
      <Button
        size="lg"
        className="min-h-14 w-full max-w-xs text-base max-sm:border-press max-sm:bg-card max-sm:text-foreground max-sm:shadow-press"
        onClick={onReady}
      >
        {t("ready")}
      </Button>
      <p className="text-sm text-muted-foreground">
        {t("readyHint", { name })}
      </p>
      <NewTabLink label={t("noPhoneOpen")} />
    </>
  );
}

function StampStep({ name, onBack }: { name: string; onBack: () => void }) {
  const t = useTranslations("try");
  const ta = useTranslations("hostApp");
  const tc = useTranslations("common");
  const { code, seconds, failed } = useTryCode();

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  const typed =
    code &&
    `${formatShortId(code.shortId)} ${code.digits.slice(0, 3)} ${code.digits.slice(3)}`;

  return (
    <>
      <p className="text-lg font-medium">{t("scanThis")}</p>
      {!code || !typed ? (
        <p role="status" className="py-16 text-muted-foreground">
          {failed ? t("retrying") : tc("loading")}
        </p>
      ) : (
        <>
          <div
            className={qrBox}
            data-testid="try-stamp-qr"
            data-payload={code.payload}
          >
            <QrSvg
              value={`${window.location.origin}/s/${code.payload}`}
              label={ta("qrLabel", { name })}
            />
          </div>
          <p
            role="timer"
            className="font-semibold tabular-nums"
            data-testid="try-seconds"
          >
            {failed ? t("retrying") : ta("newCodeIn", { seconds })}
          </p>

          <section className="flex w-full flex-col items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-border">
            <h2 className="font-semibold">{t("noPhoneType")}</h2>
            <p
              dir="ltr"
              className="font-mono text-xl font-semibold tracking-widest"
              data-testid="try-code"
            >
              {typed}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                size="lg"
                variant="outline"
                className="min-h-touch px-4"
                onClick={() => void copy(typed)}
              >
                <Copy aria-hidden="true" />
                {t("copy")}
              </Button>
              <NewTabLink label={t("openTab")} />
            </div>
          </section>
        </>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          size="lg"
          variant="ghost"
          className="min-h-touch px-4"
          onClick={onBack}
        >
          <ArrowLeft aria-hidden="true" className="rtl:rotate-180" />
          {tc("back")}
        </Button>
        <Link
          href="/impact"
          className={buttonVariants({
            variant: "ghost",
            size: "lg",
            className: "min-h-touch px-4",
          })}
        >
          {t("seeBoard")}
        </Link>
      </div>
    </>
  );
}

/** Opens a passport in a new tab, then the page where the code is typed. */
function NewTabLink({ label }: { label: string }) {
  const locale = useLocale();
  return (
    <Link
      href={{ pathname: "/start", query: { returnTo: `/${locale}/scan` } }}
      target="_blank"
      className={buttonVariants({
        variant: "outline",
        size: "lg",
        className: "min-h-touch px-4",
      })}
    >
      <ExternalLink className="rtl:-scale-x-100" aria-hidden="true" />
      {label}
    </Link>
  );
}
