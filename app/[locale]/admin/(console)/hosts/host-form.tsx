"use client";

import { useLocale, useTranslations } from "next-intl";
import { startTransition, useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { saveHost, type HostFormState } from "@/lib/actions/admin-hosts";
import type { HostFormData } from "@/lib/data/admin";
import { pick, type CategoryView, type TownView } from "@/lib/data/types";
import { cn } from "@/lib/utils";

const textareaClass =
  "min-h-24 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

function Field({
  name,
  label,
  defaultValue,
  dir,
  multiline,
  maxLength,
  error,
}: {
  name:
    | "nameEn"
    | "nameAr"
    | "bioEn"
    | "bioAr"
    | "storyTitleEn"
    | "storyTitleAr"
    | "storyTextAr"
    | "storyTextEn";
  label: string;
  defaultValue?: string;
  dir: "ltr" | "rtl";
  multiline?: boolean;
  maxLength: number;
  error: string | null;
}) {
  const err = error;
  const id = `f-${name}`;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <textarea
          id={id}
          name={name}
          dir={dir}
          lang={dir === "rtl" ? "ar" : "en"}
          defaultValue={defaultValue}
          maxLength={maxLength}
          aria-invalid={err ? true : undefined}
          className={textareaClass}
        />
      ) : (
        <Input
          id={id}
          name={name}
          dir={dir}
          lang={dir === "rtl" ? "ar" : "en"}
          defaultValue={defaultValue}
          maxLength={maxLength}
          aria-invalid={err ? true : undefined}
          className="h-11 text-base"
        />
      )}
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}

export function HostForm({
  initial,
  towns,
  categories,
}: {
  initial?: HostFormData;
  towns: (TownView & { id: string })[];
  categories: (CategoryView & { id: string })[];
}) {
  const t = useTranslations("admin.form");
  const locale = useLocale();
  const router = useRouter();
  const [state, action, pending] = useActionState<HostFormState, FormData>(
    saveHost,
    { ok: false },
  );
  const e = state.errors ?? {};
  const fieldError = (name: string) =>
    (e as Record<string, string | undefined>)[name];

  useEffect(() => {
    if (state.ok && state.savedAt) {
      toast.success(t("saved"));
      router.push("/admin/hosts");
      router.refresh();
    }
  }, [state.ok, state.savedAt, router, t]);

  const errorText = (code?: string) =>
    code === "tooLong"
      ? t("errorTooLong")
      : code === "categories"
        ? t("errorCategories")
        : code === "story"
          ? t("errorStory")
          : code === "generic"
            ? t("errorGeneric")
            : code
              ? t("errorRequired")
              : null;

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        // Calling the action ourselves keeps the typed values if validation fails.
        startTransition(() => action(data));
      }}
      className="flex max-w-2xl flex-col gap-5"
      noValidate
    >
      <input type="hidden" name="hostId" value={initial?.id ?? ""} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          error={errorText(fieldError("nameEn"))}
          name="nameEn"
          label={t("nameEn")}
          defaultValue={initial?.nameEn}
          dir="ltr"
          maxLength={80}
        />
        <Field
          error={errorText(fieldError("nameAr"))}
          name="nameAr"
          label={t("nameAr")}
          defaultValue={initial?.nameAr}
          dir="rtl"
          maxLength={80}
        />
        <Field
          error={errorText(fieldError("bioEn"))}
          name="bioEn"
          label={t("bioEn")}
          defaultValue={initial?.bioEn}
          dir="ltr"
          multiline
          maxLength={1000}
        />
        <Field
          error={errorText(fieldError("bioAr"))}
          name="bioAr"
          label={t("bioAr")}
          defaultValue={initial?.bioAr}
          dir="rtl"
          multiline
          maxLength={1000}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="f-town">{t("town")}</Label>
        <select
          id="f-town"
          name="townId"
          defaultValue={initial?.townId ?? ""}
          aria-invalid={e.townId ? true : undefined}
          className="h-11 rounded-lg border border-input bg-transparent px-3 text-base"
        >
          <option value="" disabled>
            {t("townPlaceholder")}
          </option>
          {towns.map((town) => (
            <option key={town.id} value={town.id}>
              {pick(town.name, locale)}
            </option>
          ))}
        </select>
        {e.townId && (
          <p className="text-sm text-destructive">{t("errorRequired")}</p>
        )}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t("categories")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {categories.map((c) => (
            <label
              key={c.id}
              className="flex min-h-touch items-center gap-3 rounded-lg px-3 ring-1 ring-border has-checked:bg-accent"
            >
              <input
                type="checkbox"
                name="categoryIds"
                value={c.id}
                defaultChecked={initial?.categoryIds.includes(c.id)}
                className="size-5"
              />
              {pick(c.name, locale)}
            </label>
          ))}
        </div>
        {e.categoryIds && (
          <p className="text-sm text-destructive">{t("errorCategories")}</p>
        )}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label className="flex min-h-touch items-center gap-3">
          <input
            type="checkbox"
            name="isYoung"
            defaultChecked={initial?.isYoung}
            className="size-5"
          />
          {t("young")}
        </label>
        <label className="flex min-h-touch items-center gap-3">
          <input
            type="checkbox"
            name="approved"
            defaultChecked={initial?.approved ?? true}
            className="size-5"
          />
          {t("approved")}
        </label>
      </div>

      <fieldset
        className={cn(
          "flex flex-col gap-4 rounded-2xl p-4 ring-1 ring-border",
          e.story && "ring-destructive",
        )}
      >
        <legend className="px-1 text-sm font-semibold">
          {t("storyHeading")}
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            error={errorText(fieldError("storyTitleEn"))}
            name="storyTitleEn"
            label={t("storyTitleEn")}
            dir="ltr"
            maxLength={120}
          />
          <Field
            error={errorText(fieldError("storyTitleAr"))}
            name="storyTitleAr"
            label={t("storyTitleAr")}
            dir="rtl"
            maxLength={120}
          />
        </div>
        <Field
          error={errorText(fieldError("storyTextAr"))}
          name="storyTextAr"
          label={t("storyTextAr")}
          dir="rtl"
          multiline
          maxLength={5000}
        />
        <Field
          error={errorText(fieldError("storyTextEn"))}
          name="storyTextEn"
          label={t("storyTextEn")}
          dir="ltr"
          multiline
          maxLength={5000}
        />
        {e.story && (
          <p className="text-sm text-destructive">{t("errorStory")}</p>
        )}
      </fieldset>

      {e.form && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t("errorGeneric")}
        </p>
      )}

      <Button
        type="submit"
        size="lg"
        className="min-h-12 self-start px-6"
        disabled={pending}
      >
        {initial ? t("submitUpdate") : t("submitCreate")}
      </Button>
    </form>
  );
}
