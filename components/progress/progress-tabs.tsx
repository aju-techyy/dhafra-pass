"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/collections", key: "collections" },
  { href: "/achievements", key: "achievements" },
] as const;

export function ProgressTabs() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("progress")}
      className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
    >
      {TABS.map(({ href, key }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-touch items-center justify-center rounded-lg text-sm font-semibold text-muted-foreground transition-colors",
              active && "bg-background text-foreground shadow-card",
            )}
          >
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
