"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export type ErrorScreenProps = {
  error: Error & { digest?: string };
  retry: () => void;
};

/** Every error.tsx shows this: what happened in plain words, and two ways on. */
export function ErrorScreen({ error, retry }: ErrorScreenProps) {
  const t = useTranslations("errors");
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div
      role="alert"
      className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-start justify-center gap-4 px-4 py-10"
      data-testid="error-screen"
    >
      <h1 className="text-title font-semibold">{t("errorTitle")}</h1>
      <p className="text-muted-foreground">{t("errorBody")}</p>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" className="min-h-touch px-5" onClick={() => retry()}>
          {t("tryAgain")}
        </Button>
        <Link
          href="/"
          className={buttonVariants({
            variant: "outline",
            size: "lg",
            className: "min-h-touch px-5",
          })}
        >
          {t("goHome")}
        </Link>
      </div>
    </div>
  );
}
