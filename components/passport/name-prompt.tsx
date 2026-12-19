"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { setDisplayName } from "@/lib/actions/profile";
import { attempt } from "@/lib/attempt";

/** Asks for a display name when the passport was created silently by a first scan. */
export function NamePrompt({
  onSaved,
  onLater,
}: {
  onSaved?: () => void;
  onLater?: () => void;
}) {
  const t = useTranslations("claim");
  const ts = useTranslations("start");
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || name.trim().length > 40) {
      setError(ts("errorName"));
      return;
    }
    setBusy(true);
    const result = await attempt(() => setDisplayName(name));
    setBusy(false);
    if (!result.ok) {
      setError(
        result.error === "invalid_name" ? ts("errorName") : ts("errorStart"),
      );
      return;
    }
    onSaved?.();
    router.refresh();
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border"
      noValidate
    >
      <Label htmlFor="prompt-name" className="text-base font-semibold">
        {t("namePrompt")}
      </Label>
      <Input
        id="prompt-name"
        autoComplete="nickname"
        maxLength={40}
        value={name}
        placeholder={ts("namePlaceholder")}
        onChange={(e) => setName(e.target.value)}
        className="h-12 text-base"
        aria-invalid={error ? true : undefined}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="submit"
          size="lg"
          className="min-h-12 flex-1"
          disabled={busy}
        >
          {t("nameSave")}
        </Button>
        {onLater && (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="min-h-12"
            onClick={onLater}
          >
            {t("nameLater")}
          </Button>
        )}
      </div>
    </form>
  );
}
