"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useOnline } from "@/lib/offline/use-online";
import { cn } from "@/lib/utils";

/**
 * The host home also opens without signal, but these screens can't work there.
 * Offline it says so instead of leading to a browser error page.
 */
export function NeedsSignalLink({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("hostApp");
  const online = useOnline();
  if (online)
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  return (
    <span aria-disabled="true" className={cn(className, "opacity-60")}>
      {children}
      <span className="text-sm font-medium">{t("needsSignal")}</span>
    </span>
  );
}
