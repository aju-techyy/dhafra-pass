"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Two pages that belong together, shown as tabs. */
export function LinkTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: { href: string; label: string }[];
}) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={label}
      className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
    >
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-touch items-center justify-center rounded-lg text-sm font-semibold text-muted-foreground transition-colors",
              active && "bg-background text-foreground shadow-card",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
