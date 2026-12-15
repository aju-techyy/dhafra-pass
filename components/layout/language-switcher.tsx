"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";

export function LanguageSwitcher() {
  const t = useTranslations("language");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const next = locale === "ar" ? "en" : "ar";

  function switchLocale() {
    // Keep the current page and its query string (e.g. ?h=<host>) in the new language.
    const href = `${pathname}${window.location.search}`;
    startTransition(() => {
      router.replace(href, { locale: next });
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
