"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { Scanner } from "@/components/qr/scanner";
import { ClaimFlow } from "@/components/stamp/claim-flow";
import { DeepLinkClaim } from "@/components/stamp/deep-link-claim";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractPayload, parseManualCode } from "@/lib/crypto/stamp-code";
import { warmUpClaims } from "@/lib/stamps/warm-up";
import { useHydrated } from "@/lib/use-hydrated";

type Claim = {
  source: { payload: string } | { code: string };
  scannedAt: number;
  key: number;
};

export function ScanView() {
  const t = useTranslations("scan");
  const [claim, setClaim] = useState<Claim | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Set by the service worker when a stamp link is opened without signal.
  // The kept page was rendered without it, so read it only after hydration.
  const hydrated = useHydrated();
  const param = useSearchParams().get("p");
  const linked = hydrated ? param : null;

  useEffect(warmUpClaims, []);

  const onScan = useCallback(
    (text: string) => {
      const scannedAt = Date.now(); // record the scan moment first
      const payload = extractPayload(text);
      if (!payload) {
        setMessage(t("notOurs"));
        return;
      }
      setMessage(null);
      setClaim({ source: { payload }, scannedAt, key: scannedAt });
    },
    [t],
  );

  function onManualSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Read from the field, so text typed while the page was loading counts too.
    const manual = String(new FormData(e.currentTarget).get("code") ?? "");
    if (!parseManualCode(manual)) {
      setMessage(t("manualInvalid"));
      return;
    }
    setMessage(null);
    setClaim({
      source: { code: manual },
      scannedAt: Date.now(),
      key: Date.now(),
    });
  }

  if (claim) {
    return (
      <ClaimFlow
        key={claim.key}
        source={claim.source}
        scannedAt={claim.scannedAt}
        onReset={() => setClaim(null)}
      />
    );
  }

  if (linked) return <DeepLinkClaim payload={linked.slice(0, 300)} />;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-title font-bold">{t("title")}</h1>
        <p className="mt-1 text-muted-foreground">{t("hint")}</p>
      </div>

      <Scanner onResult={onScan} />

      {message && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {message}
        </p>
      )}

      <form
        onSubmit={onManualSubmit}
        className="flex flex-col gap-2"
        noValidate
      >
        <Label htmlFor="manual-code">{t("manualLabel")}</Label>
        <div className="flex gap-2">
          <Input
            id="manual-code"
            name="code"
            dir="ltr"
            inputMode="text"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            maxLength={30}
            placeholder={t("manualPlaceholder")}
            className="h-12 flex-1 font-mono text-base tracking-wider"
          />
          <SubmitButton size="lg" className="min-h-12 px-5">
            {t("manualSubmit")}
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}
