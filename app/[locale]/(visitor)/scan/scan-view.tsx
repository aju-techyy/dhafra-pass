"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useState, useSyncExternalStore } from "react";
import { Scanner } from "@/components/qr/scanner";
import { ClaimFlow } from "@/components/stamp/claim-flow";
import { DeepLinkClaim } from "@/components/stamp/deep-link-claim";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractPayload, parseManualCode } from "@/lib/crypto/stamp-code";

type Claim = {
  source: { payload: string } | { code: string };
  scannedAt: number;
  key: number;
};

export function ScanView() {
  const t = useTranslations("scan");
  const [claim, setClaim] = useState<Claim | null>(null);
  const [manual, setManual] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  // Set by the service worker when a stamp link is opened without signal.
  // The kept page was rendered without it, so read it only after hydration.
  const hydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const param = useSearchParams().get("p");
  const linked = hydrated ? param : null;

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

  function onManualSubmit(e: React.FormEvent) {
    e.preventDefault();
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
        onReset={() => {
          setClaim(null);
          setManual("");
        }}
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
            dir="ltr"
            inputMode="text"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            maxLength={30}
            placeholder={t("manualPlaceholder")}
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            className="h-12 flex-1 font-mono text-base tracking-wider"
          />
          <Button type="submit" size="lg" className="min-h-12 px-5">
            {t("manualSubmit")}
          </Button>
        </div>
      </form>
    </div>
  );
}
