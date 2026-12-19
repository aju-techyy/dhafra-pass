"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { CategoryPicker } from "@/components/host/category-picker";
import { useRouter } from "@/i18n/navigation";
import { saveInterests } from "@/lib/actions/profile";
import type { FormOptions } from "@/lib/data/form-options";

export function InterestsForm({
  categories,
  selected,
}: {
  categories: FormOptions["categories"];
  selected: string[];
}) {
  const t = useTranslations("discover");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [saving, startSaving] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const picked = new FormData(e.currentTarget).getAll("categoryIds");
    setFailed(false);
    startSaving(async () => {
      const result = await saveInterests(picked).catch(() => ({ ok: false }));
      if (result.ok) router.push("/discover");
      else setFailed(true);
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <CategoryPicker
        categories={categories}
        selected={selected}
        legend={t("interestsHint")}
        locale={locale}
      />
      {failed && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t("interestsError")}
        </p>
      )}
      <SubmitButton size="lg" className="min-h-14 text-base" disabled={saving}>
        {saving ? tc("saving") : tc("save")}
      </SubmitButton>
    </form>
  );
}
