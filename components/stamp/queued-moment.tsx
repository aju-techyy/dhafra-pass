"use client";

import { useTranslations } from "next-intl";
import { WaitingStampArt } from "@/components/offline/waiting-stamps";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

const choice = {
  variant: "outline",
  size: "lg",
  className: "min-h-12",
} as const;

/** The scan is safe on this phone; the stamp arrives when there's signal. */
export function QueuedMoment({ onReset }: { onReset?: () => void }) {
  const t = useTranslations("offline");
  const tc = useTranslations("claim");
  return (
    <section
      className="flex flex-1 flex-col items-center justify-center gap-5 py-10 text-center"
      data-testid="claim-queued"
    >
      <WaitingStampArt size={200} />
      <h1 className="text-title font-bold">{t("savedTitle")}</h1>
      <p className="max-w-sm text-muted-foreground" role="status">
        {t("savedBody")}
      </p>
      <div className="grid w-full max-w-md grid-cols-2 gap-2">
        <Link href="/passport" className={buttonVariants(choice)}>
          {tc("toPassport")}
        </Link>
        {onReset ? (
          <Button type="button" {...choice} onClick={onReset}>
            {tc("collectAnother")}
          </Button>
        ) : (
          <Link href="/scan" className={buttonVariants(choice)}>
            {tc("collectAnother")}
          </Link>
        )}
      </div>
    </section>
  );
}
