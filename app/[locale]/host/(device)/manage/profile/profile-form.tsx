"use client";

import { useLocale, useTranslations } from "next-intl";
import { TextField } from "@/components/forms/field";
import { CategoryPicker } from "@/components/host/category-picker";
import { useSave } from "@/components/host/use-save";
import { Button } from "@/components/ui/button";
import { saveProfile } from "@/lib/actions/host-manage";
import type { FormOptions } from "@/lib/data/form-options";
import type { EditableProfile } from "@/lib/data/host-device";

export function ProfileForm({
  hostId,
  profile,
  categories,
}: {
  hostId: string;
  profile: EditableProfile;
  categories: FormOptions["categories"];
}) {
  const t = useTranslations("admin.form");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { save, saving, error } = useSave();

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        save(() =>
          saveProfile({
            hostId,
            bioEn: String(form.get("bioEn") ?? ""),
            bioAr: String(form.get("bioAr") ?? ""),
            categoryIds: form.getAll("categoryIds").map(String),
          }),
        );
      }}
    >
      <TextField
        name="bioAr"
        label={t("bioAr")}
        defaultValue={profile.bioAr}
        dir="rtl"
        multiline
        maxLength={1000}
      />
      <TextField
        name="bioEn"
        label={t("bioEn")}
        defaultValue={profile.bioEn}
        dir="ltr"
        multiline
        maxLength={1000}
      />
      <CategoryPicker
        categories={categories}
        selected={profile.categoryIds}
        legend={t("categories")}
        locale={locale}
      />
      {error && (
        <p role="alert" className="font-medium text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        className="min-h-14 text-base"
        disabled={saving}
      >
        {saving ? tc("saving") : tc("save")}
      </Button>
    </form>
  );
}
