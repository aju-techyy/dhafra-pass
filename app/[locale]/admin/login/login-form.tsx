"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeReturnTo } from "@/lib/auth/return-to";
import { createClient } from "@/lib/supabase/client";
import { waitForSession } from "@/lib/supabase/wait-for-session";

export function LoginForm() {
  // useSearchParams needs a Suspense boundary (BUILD_SPEC §12).
  return (
    <Suspense>
      <LoginFormInner />
    </Suspense>
  );
}

function LoginFormInner() {
  const t = useTranslations("admin");
  const tm = useTranslations("messages.errors");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: signInError } = await createClient().auth.signInWithPassword(
      {
        email: email.trim(),
        password,
      },
    );
    if (signInError) {
      // Only the server saying no means the password is wrong.
      setError(
        signInError.status === 400
          ? t("loginError")
          : signInError.status === 429
            ? tm("rate_limited")
            : tm("network"),
      );
      setBusy(false);
      return;
    }
    await waitForSession();
    // Full reload after sign-in so the proxy sees the new cookie (BUILD_SPEC §2.1).
    window.location.assign(
      safeReturnTo(searchParams.get("returnTo"), `/${locale}/admin`),
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="admin-email">{t("email")}</Label>
        <Input
          id="admin-email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-12 text-base"
          dir="ltr"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="admin-password">{t("password")}</Label>
        <Input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-12 text-base"
          dir="ltr"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <SubmitButton size="lg" className="min-h-12" disabled={busy}>
        {busy ? t("signingIn") : t("signIn")}
      </SubmitButton>
    </form>
  );
}
