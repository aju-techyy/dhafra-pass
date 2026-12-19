"use client";

import { useTranslations } from "next-intl";
import { useUnread } from "@/lib/messages/use-unread";
import { cn } from "@/lib/utils";

/** Number of conversations with something new. Nothing at all when there are none. */
export function UnreadBadge({
  hostId,
  className,
}: {
  hostId?: string;
  className?: string;
}) {
  const t = useTranslations("messages");
  const count = useUnread(hostId);
  if (count === 0) return null;
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 text-xs font-bold text-primary-foreground",
        className,
      )}
      data-testid="unread-badge"
    >
      <span aria-hidden="true">{count > 9 ? "9+" : count}</span>
      <span className="sr-only">{t("unread", { count })}</span>
    </span>
  );
}
