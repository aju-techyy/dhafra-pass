"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { QrSvg } from "@/components/qr/qr-svg";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createPairingToken } from "@/lib/actions/admin-hosts";

function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function PairDialog({ hostId, name }: { hostId: string; name: string }) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<{ url: string; expiresAt: number } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [pending, startTransition] = useTransition();

  function generate() {
    setFailed(false);
    startTransition(async () => {
      const result = await createPairingToken({ hostId });
      if (!result.ok) {
        setFailed(true);
        return;
      }
      // Locale-free link: the host phone opens it in its own language.
      setNow(Date.now());
      setLink({
        url: `${window.location.origin}/host/pair/${result.token}`,
        expiresAt: result.expiresAt,
      });
    });
  }

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  const left = link ? link.expiresAt - now : 0;
  const expired = link !== null && left <= 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) generate();
        else setLink(null);
      }}
    >
      <DialogTrigger asChild>
        <Button size="lg" variant="outline" className="min-h-touch">
          {t("pairDevice")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("pairTitle", { name })}</DialogTitle>
          <DialogDescription>{t("pairBody")}</DialogDescription>
        </DialogHeader>

        {failed && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {tc("tryAgain")}
          </p>
        )}

        {link && !expired && (
          <div className="flex flex-col items-center gap-3">
            <div className="w-full max-w-72 rounded-2xl bg-white p-3 ring-1 ring-border">
              <QrSvg value={link.url} label={t("pairLink")} />
            </div>
            <p className="text-sm font-medium tabular-nums" role="timer">
              {t("pairExpires", { time: mmss(left) })}
            </p>
            <details className="w-full text-sm">
              <summary className="cursor-pointer text-muted-foreground">
                {t("pairLink")}
              </summary>
              <p
                className="mt-2 font-mono text-xs break-all"
                dir="ltr"
                data-testid="pair-url"
              >
                {link.url}
              </p>
            </details>
          </div>
        )}

        {expired && <p className="text-sm font-medium">{t("pairExpired")}</p>}

        {(expired || failed) && (
          <Button
            size="lg"
            className="min-h-touch"
            onClick={generate}
            disabled={pending}
          >
            {t("pairNew")}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
