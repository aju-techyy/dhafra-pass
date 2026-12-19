"use client";

import { Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useInstall } from "@/lib/offline/install";

/** Only where the browser can install the app, and it isn't installed yet. */
export function InstallButton() {
  const t = useTranslations("common");
  const install = useInstall();
  if (!install) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      size="lg"
      className="min-h-12 gap-2 text-base ring-1 ring-border"
      onClick={install}
      data-testid="install"
    >
      <Smartphone className="size-5!" aria-hidden="true" />
      {t("install")}
    </Button>
  );
}
