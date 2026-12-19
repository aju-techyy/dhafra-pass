"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { clearClaims } from "@/lib/offline/claim-queue";
import { forgetOfflinePages } from "@/lib/offline/page-cache";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const t = useTranslations("common");
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      className="min-h-touch px-3"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await createClient().auth.signOut();
        await Promise.allSettled([forgetOfflinePages(), clearClaims()]);
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload after sign-in/out so the proxy sees the new cookie (BUILD_SPEC §2.1)
        window.location.assign(`/${locale}`);
      }}
    >
      {t("signOut")}
    </Button>
  );
}
