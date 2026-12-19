"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { HostCard } from "@/components/network/host-card";
import { MotifIcon } from "@/components/stamp/motifs";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { CategoryView, HostSummary, TownView } from "@/lib/data/types";
import { pick } from "@/lib/data/types";
import { splitByInterest } from "@/lib/discover/order";
import { cn } from "@/lib/utils";

type Filter = { category: string | null; town: string | null };

/**
 * Filters on the phone, so choosing is instant on weak signal. The choice is
 * kept in the address, for sharing, reloading and switching language.
 */
export function DiscoverView({
  hosts: all,
  categories,
  towns,
  interests,
  met,
  initial,
  canPick,
}: {
  hosts: HostSummary[];
  categories: CategoryView[];
  towns: TownView[];
  /** Slugs of the categories this visitor picked. */
  interests: string[];
  /** Ids of hosts whose stamp they have. */
  met: string[];
  initial: Filter;
  canPick: boolean;
}) {
  const t = useTranslations("discover");
  const locale = useLocale();
  const [filter, setFilter] = useState(initial);

  function choose(change: Partial<Filter>) {
    const next = { ...filter, ...change };
    setFilter(next);
    const search = new URLSearchParams();
    if (next.category) search.set("category", next.category);
    if (next.town) search.set("town", next.town);
    window.history.replaceState(
      null,
      "",
      search.size > 0 ? `?${search}` : window.location.pathname,
    );
  }

  const hosts = all.filter(
    (h) =>
      (!filter.category ||
        h.categories.some((c) => c.slug === filter.category)) &&
      (!filter.town || h.town.slug === filter.town),
  );
  const { matching, others } = splitByInterest(hosts, interests);
  const section = (title: string | null, list: HostSummary[]) =>
    list.length > 0 && (
      <section className="flex flex-col gap-3">
        {title && <h2 className="text-lg font-semibold">{title}</h2>}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {list.map((h) => (
            <HostCard key={h.id} host={h} met={met.includes(h.id)} />
          ))}
        </ul>
      </section>
    );

  return (
    <>
      <Choices
        label={t("category")}
        all={t("allCategories")}
        items={categories.map((c) => ({
          key: c.slug,
          label: pick(c.name, locale),
          icon: <MotifIcon icon={c.icon} className="size-5" />,
        }))}
        selected={filter.category}
        onSelect={(category) => choose({ category })}
      />
      <Choices
        label={t("town")}
        all={t("allTowns")}
        items={towns.map((x) => ({
          key: x.slug,
          label: pick(x.name, locale),
        }))}
        selected={filter.town}
        onSelect={(town) => choose({ town })}
      />

      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p role="status" className="text-sm text-muted-foreground">
          {t("count", { count: hosts.length })}
        </p>
        {canPick && (
          <Link
            href="/discover/interests"
            className="inline-flex min-h-touch items-center text-sm font-medium underline underline-offset-4"
          >
            {interests.length > 0 ? t("changeInterests") : t("addInterests")}
          </Link>
        )}
      </div>

      {hosts.length === 0 && (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-dashed p-8 text-center">
          <p className="text-lg font-semibold">{t("empty")}</p>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="min-h-12 px-6"
            onClick={() => choose({ category: null, town: null })}
          >
            {t("seeEveryone")}
          </Button>
        </section>
      )}
      {section(t("matching"), matching)}
      {section(matching.length > 0 ? t("others") : null, others)}
    </>
  );
}

/** One row of choices; on a phone it scrolls sideways. */
function Choices({
  label,
  all,
  items,
  selected,
  onSelect,
}: {
  label: string;
  all: string;
  items: { key: string; label: string; icon?: React.ReactNode }[];
  selected: string | null;
  onSelect: (key: string | null) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-4 overflow-x-auto px-4 py-1"
    >
      <div className="flex w-max gap-2 pe-4">
        {[{ key: null, label: all, icon: null }, ...items].map((c) => {
          const active = c.key === selected;
          return (
            <button
              key={c.key ?? ""}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(c.key)}
              className={cn(
                "flex min-h-touch items-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap ring-1 ring-border",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-card hover:bg-muted",
              )}
            >
              {c.icon}
              {c.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
