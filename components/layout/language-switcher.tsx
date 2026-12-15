"use client";

import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";

export function LanguageSwitcher() {
  const t = useTranslations("language");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const [isPending, startTransition] = useTransition();

  const next = locale === "ar" ? "en" : "ar";

  function switchLocale() {
    startTransition(() => {
      // Keep the current route (and its dynamic params) in the new language.
      router.replace(
        // @ts-expect-error -- pathname + params always form a valid route here
        { pathname, params },
        { locale: next },
      );
    });
  }

  return (
    <Button
      type="button"
      variant="ghost"
      className="min-h-touch px-3"
      onClick={switchLocale}
      disabled={isPending}
      aria-label={t("switchToAria")}
      lang={next}
      data-testid="language-switch"
    >
      {t("switchTo")}
    </Button>
  );
}
