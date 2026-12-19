"use client";

import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/field";
import {
  HostFields,
  StoryFields,
  useHostFieldErrors,
} from "@/components/host/host-fields";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { applyToHost, type ApplyState } from "@/lib/actions/apply";
import { attempt } from "@/lib/attempt";
import type { FormOptions } from "@/lib/data/form-options";
import { useFocusInvalid } from "@/lib/use-focus-invalid";

async function apply(prev: ApplyState, form: FormData): Promise<ApplyState> {
  const result = await attempt(() => applyToHost(prev, form));
  return "error" in result
    ? { ok: false, errors: { form: "generic" } }
    : result;
}

export function ApplyForm({ options }: { options: FormOptions }) {
  const t = useTranslations("apply");
  const tp = useTranslations("privacy");
  const [state, action, pending] = useActionState<ApplyState, FormData>(apply, {
    ok: false,
  });
  const error = useHostFieldErrors(state.errors);
  const top = useRef<HTMLDivElement>(null);
  const form = useFocusInvalid(state.errors);

  useEffect(() => {
    if (state.ok) top.current?.scrollIntoView({ block: "center" });
  }, [state.ok]);

  if (state.ok) {
    return (
      <div
        ref={top}
        role="status"
        className="flex flex-col items-center gap-4 rounded-3xl bg-paper p-8 text-center ring-1 ring-border"
        data-testid="apply-done"
      >
        <CircleCheck className="size-16 text-success" aria-hidden="true" />
        <h2 className="text-title font-bold">{t("doneTitle")}</h2>
        <p className="text-lg">{t("doneBody")}</p>
        <Link
          href="/"
          className={buttonVariants({
            variant: "outline",
            size: "lg",
            className: "min-h-12 px-6",
          })}
        >
          {t("doneHome")}
        </Link>
      </div>
    );
  }

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        startTransition(() => action(form));
      }}
    >
      <HostFields options={options} errors={state.errors} />
      <TextField
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        dir="ltr"
        label={t("phone")}
        hint={t("phoneHint")}
        error={error("phone")}
        maxLength={30}
      />
      <StoryFields errors={state.errors} />
      {/* Only bots fill this in. */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />
      {state.errors && (
        <p role="alert" className="font-medium text-destructive">
          {error("form") ?? t("checkFields")}
        </p>
      )}
      <SubmitButton size="lg" className="min-h-14 text-base" disabled={pending}>
        {pending ? t("sending") : t("submit")}
      </SubmitButton>
      <Link
        href="/privacy"
        className="inline-flex min-h-touch items-center self-start text-sm text-muted-foreground underline underline-offset-4"
      >
        {tp("title")}
      </Link>
    </form>
  );
}
