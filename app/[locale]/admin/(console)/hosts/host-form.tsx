"use client";

import { useTranslations } from "next-intl";
import { startTransition, useActionState, useEffect } from "react";
import { toast } from "sonner";
import { SubmitButton } from "@/components/forms/submit-button";
import {
  HostFields,
  StoryFields,
  useHostFieldErrors,
} from "@/components/host/host-fields";
import { useRouter } from "@/i18n/navigation";
import { saveHost, type HostFormState } from "@/lib/actions/admin-hosts";
import type { HostFormData } from "@/lib/data/admin";
import type { FormOptions } from "@/lib/data/form-options";

export function HostForm({
  initial,
  options,
}: {
  initial?: HostFormData;
  options: FormOptions;
}) {
  const t = useTranslations("admin.form");
  const router = useRouter();
  const [state, action, pending] = useActionState<HostFormState, FormData>(
    saveHost,
    { ok: false },
  );
  const error = useHostFieldErrors(state.errors);

  useEffect(() => {
    if (state.ok && state.savedAt) {
      toast.success(t("saved"));
      router.push("/admin/hosts");
      router.refresh();
    }
  }, [state.ok, state.savedAt, router, t]);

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
      <HostFields initial={initial} options={options} errors={state.errors} />
      <label className="flex min-h-touch items-center gap-3">
        <input
          type="checkbox"
          name="approved"
          defaultChecked={initial?.approved ?? true}
          className="size-5"
        />
        {t("approved")}
      </label>
      <StoryFields errors={state.errors} />
      {error("form") && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error("form")}
        </p>
      )}
      <SubmitButton
        size="lg"
        className="min-h-12 self-start px-6"
        disabled={pending}
      >
        {initial ? t("submitUpdate") : t("submitCreate")}
      </SubmitButton>
    </form>
  );
}
