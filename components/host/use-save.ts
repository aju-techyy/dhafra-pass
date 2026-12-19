"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import type { ManageResult } from "@/lib/actions/host-manage";
import { attempt } from "@/lib/attempt";

/** Saving from a host form: busy state, translated error, "Saved", fresh page. */
export function useSave() {
  const t = useTranslations("manage");
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save(
    action: () => Promise<ManageResult>,
    onSaved?: () => void,
    message = t("saved"),
  ) {
    setError(null);
    startSaving(async () => {
      const result = await attempt(action);
      if (!result.ok) {
        setError(t(`errors.${result.error}`));
        return;
      }
      toast.success(message);
      onSaved?.();
      router.refresh();
    });
  }

  return { save, saving, error, setError };
}
