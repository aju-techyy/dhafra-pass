"use client";

import { CircleCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { saveHostSecret } from "@/lib/offline/host-secret-store";
import { keepPagesOffline } from "@/lib/offline/page-cache";
import { createClient } from "@/lib/supabase/client";

/**
 * On the host home: saves each stamp screen and its secret on this phone, so
 * "Show my stamp" opens without signal even if it was never opened before.
 */
export function HostOfflineReady({
  hosts,
}: {
  hosts: { id: string; shortId: string }[];
}) {
  const t = useTranslations("hostApp");
  const locale = useLocale();
  const [ready, setReady] = useState(false);
  const key = hosts.map((h) => `${h.id}:${h.shortId}`).join(",");

  useEffect(() => {
    let cancelled = false;

    async function prepare() {
      const list = key
        .split(",")
        .filter(Boolean)
        .map((x) => x.split(":"));
      const { data, error } = await createClient()
        .from("host_secrets")
        .select("host_id, secret")
        .in(
          "host_id",
          list.map(([id]) => id),
        );
      if (error || (data ?? []).length !== list.length) return;
      for (const [hostId, shortId] of list) {
        const secret = data.find((r) => r.host_id === hostId)?.secret;
        if (secret) await saveHostSecret({ hostId, shortId, secret });
      }
      const kept = await keepPagesOffline(
        list.flatMap(([id]) => [
          `/${locale}/host?h=${id}`,
          `/${locale}/host/stamp?h=${id}`,
        ]),
      );
      if (!cancelled && kept) setReady(true);
    }

    const run = () => void prepare().catch(() => undefined);
    run();
    // First visit: the service worker takes over a moment after the page loads.
    navigator.serviceWorker?.addEventListener("controllerchange", run);
    window.addEventListener("online", run);
    return () => {
      cancelled = true;
      navigator.serviceWorker?.removeEventListener("controllerchange", run);
      window.removeEventListener("online", run);
    };
  }, [key, locale]);

  if (!ready) return null;
  return (
    <p
      role="status"
      className="flex items-center justify-center gap-2 font-medium text-success"
      data-testid="offline-ready"
    >
      <CircleCheck className="size-5" aria-hidden="true" />
      {t("offlineReady")}
    </p>
  );
}
