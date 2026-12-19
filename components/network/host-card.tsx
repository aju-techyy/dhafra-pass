import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Pill, SampleBadge, YoungBadge } from "@/components/common/badges";
import { Stamp } from "@/components/stamp/stamp";
import { Link } from "@/i18n/navigation";
import { pick, type HostSummary } from "@/lib/data/types";

/** A host on /discover, shown as the stamp you could collect from them. */
export function HostCard({ host, met }: { host: HostSummary; met: boolean }) {
  const t = useTranslations("discover");
  const locale = useLocale();
  return (
    <li className="flex">
      <Link
        href={`/people/${host.slug}`}
        className="flex w-full flex-col items-center gap-1.5 rounded-2xl bg-paper p-3 text-center ring-1 ring-border transition-shadow hover:shadow-card"
        data-testid="discover-host"
        data-slug={host.slug}
      >
        <Stamp host={host} size={116} />
        <span className="font-semibold">{pick(host.name, locale)}</span>
        <span className="text-sm text-muted-foreground">
          {pick(host.town.name, locale)}
        </span>
        <span className="text-xs text-muted-foreground">
          {host.categories.map((c) => pick(c.name, locale)).join(" · ")}
        </span>
        <span className="mt-auto flex flex-wrap justify-center gap-1.5 pt-1">
          {met && (
            <Pill>
              <Check className="size-3.5" aria-hidden="true" />
              {t("met")}
            </Pill>
          )}
          {host.isYoung && <YoungBadge />}
          {host.isSample && <SampleBadge />}
        </span>
      </Link>
    </li>
  );
}
