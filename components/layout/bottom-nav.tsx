"use client";

import { BookOpen, CircleUser, Layers, ScanLine, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/passport", key: "passport", Icon: BookOpen },
  { href: "/collections", key: "collections", Icon: Layers },
  { href: "/scan", key: "collect", Icon: ScanLine },
  { href: "/people", key: "people", Icon: Users },
  { href: "/me", key: "me", Icon: CircleUser },
] as const;

export function BottomNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto grid max-w-3xl grid-cols-5">
        {ITEMS.map(({ href, key, Icon }) => {
          const active =
            pathname === href ||
            pathname.startsWith(`${href}/`) ||
            (key === "collections" && pathname === "/achievements") ||
            (key === "people" && pathname.startsWith("/discover"));
          const isCollect = key === "collect";
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground transition-colors",
                  active && "text-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full",
                    isCollect && "bg-primary text-primary-foreground",
                    active && !isCollect && "bg-muted",
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
