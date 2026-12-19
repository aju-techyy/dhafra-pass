"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { clearClaims } from "@/lib/offline/claim-queue";
import { forgetOfflinePages } from "@/lib/offline/page-cache";
import { waitForSession } from "@/lib/supabase/wait-for-session";

export function PairButton({ token }: { token: string }) {
  const t = useTranslations("pair");
  const locale = useLocale();
  const [state, setState] = useState<
    "idle" | "pairing" | "done" | "expired" | "error"
  >("idle");

  async function pair() {
    setState("pairing");
    try {
      const res = await fetch("/api/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) {
        setState(body?.error === "expired" ? "expired" : "error");
        return;
      }
      setState("done");
      // Wait for the new session cookie before a full navigation (BUILD_SPEC §2.1).
      await waitForSession();
      // This phone is a host device now: drop the visitor's kept pages and scans.
      await Promise.allSettled([forgetOfflinePages(), clearClaims()]);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload after sign-in/out so the proxy sees the new cookie (BUILD_SPEC §2.1)
      window.location.assign(
        `/${locale}/host?h=${encodeURIComponent(body.hostId)}`,
      );
    } catch {
      setState("error");
    }
  }

  if (state === "expired") {
    return (
      <p role="alert" className="text-lg font-medium">
        {t("expired")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Button
        size="lg"
        className="min-h-14 text-base"
        onClick={pair}
        disabled={state === "pairing" || state === "done"}
      >
        {state === "pairing" ? t("pairing") : t("submit")}
      </Button>
      {state === "done" && <p role="status">{t("success")}</p>}
      {state === "error" && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t("error")}
        </p>
      )}
    </div>
  );
}
