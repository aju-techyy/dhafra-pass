import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** Visible "Sample" label for every sample host and story (honest data rule). */
export function SampleBadge({ className }: { className?: string }) {
  const t = useTranslations("common");
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-sample px-2 py-0.5 text-xs font-semibold text-sample-foreground",
        className,
      )}
      title={t("sampleAria")}
      aria-label={t("sampleAria")}
    >
      {t("sample")}
    </span>
  );
}

export function YoungBadge({ className }: { className?: string }) {
  const t = useTranslations("common");
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground",
        className,
      )}
    >
      {t("young")}
    </span>
  );
}

export function Pill({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium",
        className,
      )}
    >
      {children}
    </span>
  );
}
