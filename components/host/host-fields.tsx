"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { selectClass, TextField } from "@/components/forms/field";
import { Label } from "@/components/ui/label";
import type { FormOptions } from "@/lib/data/form-options";
import { pick } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { CategoryPicker } from "./category-picker";

export type HostFieldValues = {
  nameEn: string;
  nameAr: string;
  bioEn: string;
  bioAr: string;
  townId: string;
  categoryIds: string[];
  isYoung: boolean;
};

type Errors = Partial<Record<string, string>>;

/** Turns error codes from the server into text for the fields below. */
export function useHostFieldErrors(
  errors: Partial<Record<string, string>> | undefined,
) {
  const t = useTranslations("admin.form");
  return (name: string): string | null => {
    switch (errors?.[name]) {
      case undefined:
        return null;
      case "tooLong":
        return t("errorTooLong");
      case "categories":
        return t("errorCategories");
      case "story":
        return t("errorStory");
      case "phone":
        return t("errorPhone");
      case "rate_limited":
        return t("errorLimit");
      case "generic":
        return t("errorGeneric");
      default:
        return t("errorRequired");
    }
  };
}

/** The same simple fields for organisers adding a host and for people applying. */
export function HostFields({
  initial,
  options,
  errors,
}: {
  initial?: HostFieldValues;
  options: FormOptions;
  errors?: Errors;
}) {
  const t = useTranslations("admin.form");
  const locale = useLocale();
  const error = useHostFieldErrors(errors);
  const townId = useId();

  const text = (
    name: "nameEn" | "nameAr" | "bioEn" | "bioAr",
    maxLength: number,
    multiline = false,
  ) => (
    <TextField
      name={name}
      label={t(name)}
      error={error(name)}
      defaultValue={initial?.[name]}
      dir={name.endsWith("Ar") ? "rtl" : "ltr"}
      maxLength={maxLength}
      multiline={multiline}
    />
  );

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {text("nameEn", 80)}
        {text("nameAr", 80)}
        {text("bioEn", 1000, true)}
        {text("bioAr", 1000, true)}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={townId}>{t("town")}</Label>
        <select
          id={townId}
          name="townId"
          defaultValue={initial?.townId ?? ""}
          aria-invalid={error("townId") ? true : undefined}
          aria-describedby={error("townId") ? `${townId}-note` : undefined}
          className={selectClass}
        >
          <option value="" disabled>
            {t("townPlaceholder")}
          </option>
          {options.towns.map((town) => (
            <option key={town.id} value={town.id}>
              {pick(town.name, locale)}
            </option>
          ))}
        </select>
        {error("townId") && (
          <p id={`${townId}-note`} className="text-sm text-destructive">
            {error("townId")}
          </p>
        )}
      </div>

      <CategoryPicker
        categories={options.categories}
        selected={initial?.categoryIds}
        legend={t("categories")}
        error={error("categoryIds")}
        locale={locale}
      />

      <label className="flex min-h-touch items-center gap-3">
        <input
          type="checkbox"
          name="isYoung"
          defaultChecked={initial?.isYoung}
          className="size-5"
        />
        {t("young")}
      </label>
    </>
  );
}

/** Optional written story. */
export function StoryFields({ errors }: { errors?: Errors }) {
  const t = useTranslations("admin.form");
  const error = useHostFieldErrors(errors);
  const text = (
    name: "storyTitleEn" | "storyTitleAr" | "storyTextAr" | "storyTextEn",
    maxLength: number,
  ) => (
    <TextField
      name={name}
      label={t(name)}
      error={error(name)}
      dir={name.endsWith("Ar") ? "rtl" : "ltr"}
      maxLength={maxLength}
      multiline={name.startsWith("storyText")}
    />
  );
  return (
    <fieldset
      className={cn(
        "flex flex-col gap-4 rounded-2xl p-4 ring-1 ring-border",
        error("story") && "ring-destructive",
      )}
    >
      <legend className="px-1 text-sm font-semibold">
        {t("storyHeading")}
      </legend>
      <div className="grid gap-4 sm:grid-cols-2">
        {text("storyTitleEn", 120)}
        {text("storyTitleAr", 120)}
      </div>
      {text("storyTextAr", 5000)}
      {text("storyTextEn", 5000)}
      {error("story") && (
        <p className="text-sm text-destructive">{error("story")}</p>
      )}
    </fieldset>
  );
}
