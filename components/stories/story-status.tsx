import { useTranslations } from "next-intl";
import type { StoryStatus as Status } from "@/lib/data/types";
import { cn } from "@/lib/utils";

const TONE: Record<Status, string> = {
  pending: "bg-accent text-accent-foreground",
  published: "bg-success text-background",
  rejected: "bg-muted text-muted-foreground",
};

export function StoryStatus({ status }: { status: Status }) {
  const t = useTranslations("storyStatus");
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
        TONE[status],
      )}
      data-testid="story-status"
      data-status={status}
    >
      {t(status)}
    </span>
  );
}
