"use client";

import { Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { keepOptions } from "@/lib/auth/keep-options";
import {
  continueWithGoogle,
  emailPassportLink,
  linkEmail,
  type KeepResult,
} from "@/lib/auth/keep-passport";

type Problem = Extract<KeepResult, { ok: false }>["error"];

/**
 * mode "link": add an email or Google to the passport on this phone.
 * mode "open": open a passport that was kept before.
 * Renders only the methods that are set up.
 */
export function KeepPassport({ mode }: { mode: "link" | "open" }) {
  const t = useTranslations("keep");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  async function run(action: () => Promise<KeepResult>, onOk?: () => void) {
    setBusy(true);
    setProblem(null);
    const result = await action().catch((): KeepResult => ({
      ok: false,
      error: "failed",
    }));
    setBusy(false);
    if (result.ok) onOk?.();
    else setProblem(result.error);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254) {
      setProblem("invalid");
      return;
    }
    const send = mode === "link" ? linkEmail : emailPassportLink;
    void run(
      () => send(value),
      () => setSentTo(value),
    );
  }

  if (sentTo) {
    return (
      <div
        role="status"
        className="flex flex-col gap-2"
        data-testid="keep-sent"
      >
        <p className="text-lg font-semibold">{t("sentTitle")}</p>
        <p className="text-muted-foreground">
          {t.rich("sentBody", {
            email: () => (
              <bdi className="font-medium text-foreground">{sentTo}</bdi>
            ),
          })}
        </p>
        <p className="font-medium">{t("checkSpam")}</p>
        <Button
          type="button"
          variant="ghost"
          className="min-h-touch self-start px-3"
          onClick={() => setSentTo(null)}
        >
          {t("otherEmail")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {keepOptions.google && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="min-h-14 text-base"
          disabled={busy}
          onClick={() => void run(() => continueWithGoogle(mode))}
        >
          {t("google")}
        </Button>
      )}
      {keepOptions.google && keepOptions.email && (
        <p className="text-center text-sm text-muted-foreground">{t("or")}</p>
      )}
      {keepOptions.email && (
        <form onSubmit={onSubmit} className="flex flex-col gap-2" noValidate>
          <Label htmlFor="keep-email">{t("emailLabel")}</Label>
          <Input
            id="keep-email"
            type="email"
            dir="ltr"
            autoComplete="email"
            inputMode="email"
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={problem === "invalid" ? true : undefined}
            className="h-12 text-base"
          />
          <SubmitButton
            size="lg"
            className="min-h-14 text-base"
            disabled={busy}
          >
            <Mail aria-hidden="true" />
            {busy ? t("sending") : t("sendLink")}
          </SubmitButton>
        </form>
      )}
      {problem && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t(`problems.${problem}`)}
        </p>
      )}
      {problem === "taken" && email.trim() && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="min-h-12"
          disabled={busy}
          onClick={() =>
            void run(
              () => emailPassportLink(email.trim()),
              () => setSentTo(email.trim()),
            )
          }
        >
          {t("openOther")}
        </Button>
      )}
    </div>
  );
}

/** Shown after Google says the account already belongs to another passport. */
export function OpenGooglePassport() {
  const t = useTranslations("keep");
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size="lg"
      className="min-h-12"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void continueWithGoogle("open").finally(() => setBusy(false));
      }}
    >
      {t("openGoogle")}
    </Button>
  );
}
