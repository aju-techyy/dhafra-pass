"use client";

import { Copy, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { QrSvg } from "@/components/qr/qr-svg";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createPairingToken } from "@/lib/actions/admin-hosts";
import { attempt } from "@/lib/attempt";
import { whatsAppLink } from "@/lib/pairing/phone";
import { cn } from "@/lib/utils";

type Via = "qr" | "link";

const currentTime = () => Date.now();

function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Pair in person (QR, 15 min) or by message (link, 24 h). Both work once. */
export function PairDialog({
  hostId,
  name,
  phone,
}: {
  hostId: string;
  name: string;
  phone: string | null;
}) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [via, setVia] = useState<Via>("qr");
  const [link, setLink] = useState<{ url: string; expiresAt: number } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState(currentTime);
  const latest = useRef(0);

  async function generate(next: Via) {
    const request = ++latest.current;
    setVia(next);
    setLink(null);
    setFailed(false);
    setPending(true);
    const result = await attempt(() =>
      createPairingToken({ hostId, via: next }),
    );
    if (request !== latest.current) return; // switched or closed meanwhile
    setPending(false);
    if (!result.ok) {
      setFailed(true);
      return;
    }
    // Locale-free link: the host phone opens it in its own language.
    setNow(currentTime());
    setLink({
      url: `${window.location.origin}/host/pair/${result.token}`,
      expiresAt: result.expiresAt,
    });
  }

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNow(currentTime()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("pairCopied"));
    } catch {
      toast.error(t("pairCopyFailed"));
    }
  }

  const left = link ? link.expiresAt - now : 0;
  const expired = link !== null && left <= 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) void generate("qr");
        else {
          latest.current++;
          setLink(null);
        }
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
          <DialogDescription>
            {via === "qr" ? t("pairBody") : t("pairLinkBody")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {(["qr", "link"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={via === v}
              onClick={() => via !== v && void generate(v)}
              className={cn(
                "min-h-touch rounded-lg font-semibold text-muted-foreground",
                via === v && "bg-background text-foreground shadow-card",
              )}
            >
              {v === "qr" ? t("pairShowQr") : t("pairSendLink")}
            </button>
          ))}
        </div>

        {pending && <p role="status">{tc("loading")}</p>}
        {failed && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {tc("failed")}
          </p>
        )}

        {link && !expired && via === "qr" && (
          <div className="flex flex-col items-center gap-3">
            <div className="w-full max-w-72 rounded-2xl bg-white p-3 ring-1 ring-border">
              <QrSvg value={link.url} label={t("pairLink")} />
            </div>
            <p className="text-sm font-medium tabular-nums" role="timer">
              {t("pairExpires", { time: mmss(left) })}
            </p>
            <details className="w-full text-sm">
              <summary className="min-h-touch cursor-pointer py-3 text-muted-foreground">
                {t("pairLink")}
              </summary>
              <PairUrl url={link.url} />
            </details>
          </div>
        )}

        {link && !expired && via === "link" && (
          <div className="flex flex-col gap-3">
            <PairUrl url={link.url} />
            <p className="font-medium">{t("pairLinkOnce")}</p>
            <a
              href={whatsAppLink(t("pairMessage", { url: link.url }), phone)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({
                size: "lg",
                className: "min-h-12 text-base",
              })}
            >
              <MessageCircle aria-hidden="true" />
              {t("pairWhatsApp")}
            </a>
            {phone && (
              <p className="text-center text-sm text-muted-foreground">
                {t("pairWhatsAppTo")} <bdi dir="ltr">+{phone}</bdi>
              </p>
            )}
            <Button
              size="lg"
              variant="outline"
              className="min-h-12 text-base"
              onClick={() => void copy(link.url)}
            >
              <Copy aria-hidden="true" />
              {t("pairCopy")}
            </Button>
          </div>
        )}

        {expired && <p className="text-sm font-medium">{t("pairExpired")}</p>}
        {(expired || failed) && (
          <Button
            size="lg"
            className="min-h-touch"
            onClick={() => void generate(via)}
            disabled={pending}
          >
            {t("pairNew")}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PairUrl({ url }: { url: string }) {
  return (
    <p
      className="mt-2 font-mono text-xs break-all"
      dir="ltr"
      data-testid="pair-url"
    >
      {url}
    </p>
  );
}
