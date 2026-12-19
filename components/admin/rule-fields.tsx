"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { selectClass } from "@/components/forms/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminEvent } from "@/lib/data/admin-rules";
import { pick, type Bilingual } from "@/lib/data/types";
import {
  highestMin,
  needsCategory,
  needsEvents,
  needsMin,
  type RuleFields as Fields,
} from "@/lib/progress/rule-form";

export type Choice = { slug: string; name: Bilingual };

/** What a visitor has to do, for the chosen kind of rule. */
export function RuleFields({
  type,
  initial,
  categories,
  events,
  anyCategory,
}: {
  type: string;
  initial: Fields;
  categories: Choice[];
  events: AdminEvent[];
  /** Whether "any category" is a choice. */
  anyCategory: boolean;
}) {
  const t = useTranslations("admin.rules");
  const locale = useLocale();
  const id = useId();
  return (
    <>
      {needsCategory(type) && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-category`}>{t("category")}</Label>
          <select
            id={`${id}-category`}
            name="category"
            defaultValue={initial.category}
            className={selectClass}
          >
            <option value="" disabled={!anyCategory}>
              {anyCategory ? t("anyCategory") : t("chooseCategory")}
            </option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {pick(c.name, locale)}
              </option>
            ))}
          </select>
        </div>
      )}
      {needsEvents(type) && (
        <CheckList
          name="events"
          legend={t("whichEvents")}
          selected={initial.events}
          items={events.map((e) => ({
            value: e.slug,
            label: pick(e.name, locale),
          }))}
        />
      )}
      {needsMin(type) && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-min`}>{t("min")}</Label>
          <Input
            id={`${id}-min`}
            name="min"
            type="number"
            inputMode="numeric"
            min={1}
            max={highestMin(type)}
            defaultValue={initial.min}
            className="h-11 w-28 text-base"
          />
        </div>
      )}
    </>
  );
}

export function CheckList({
  name,
  legend,
  items,
  selected,
}: {
  name: string;
  legend: string;
  items: { value: string; label: string }[];
  selected: string[];
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <div className="grid max-h-80 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2">
        {items.map((item) => (
          <label
            key={item.value}
            className="flex min-h-touch items-center gap-3 rounded-lg px-3 py-2 text-sm ring-1 ring-border has-checked:bg-accent"
          >
            <input
              type="checkbox"
              name={name}
              value={item.value}
              defaultChecked={selected.includes(item.value)}
              className="size-5 shrink-0"
            />
            {item.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
