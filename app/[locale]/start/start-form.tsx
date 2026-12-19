"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { CategoryPicker } from "@/components/host/category-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveInterests, setDisplayName } from "@/lib/actions/profile";
import type { FormOptions } from "@/lib/data/form-options";
import { ensureVisitorSession } from "@/lib/supabase/ensure-session";

export function StartForm({
  categories,
  next,
}: {
  categories: FormOptions["categories"];
  /** Checked path to open afterwards. */
  next: string;
}) {
  const t = useTranslations("start");
  const locale = useLocale();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const interests = new FormData(e.currentTarget).getAll("categoryIds");
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 40) {
      setError(t("errorName"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session = await ensureVisitorSession();
      if (!session.ok) {
        setError(
          session.error === "rate_limited" ? t("errorLimit") : t("errorStart"),
        );
        return;
      }
      const result = await setDisplayName(trimmed);
      if (!result.ok) {
        setError(
          result.error === "invalid_name" ? t("errorName") : t("errorStart"),
        );
        return;
      }
      // Optional, so a problem here never blocks the passport.
      if (interests.length > 0)
        await saveInterests(interests).catch(() => undefined);
      // Full reload, so the proxy sees the new cookie (BUILD_SPEC §2.1).
      window.location.assign(next);
    } catch {
      setError(t("errorStart"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="display-name">{t("nameLabel")}</Label>
        <Input
          id="display-name"
          name="name"
          autoComplete="nickname"
          maxLength={40}
          placeholder={t("namePlaceholder")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby="display-name-hint"
          className="h-12 text-base"
          required
        />
        <p id="display-name-hint" className="text-sm text-muted-foreground">
          {t("nameHint")}
        </p>
      </div>
      {categories.length > 0 && (
        <CategoryPicker
          categories={categories}
          legend={t("interests")}
          locale={locale}
        />
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        className="min-h-14 text-base"
        disabled={busy}
      >
        {busy ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
