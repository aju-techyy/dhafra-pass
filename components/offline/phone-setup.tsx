"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { keepSessionCookie } from "@/lib/supabase/keep-session-cookie";

const COOKIE_KEPT_AT = "dp-cookie-kept-at";
const DAY_MS = 24 * 60 * 60 * 1000;

/** Once per page load: the service worker, and a daily session cookie renewal. */
export function PhoneSetup() {
  useEffect(() => {
    // Production only, so `npm run dev` never serves kept files.
    if (process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker
      ?.register("/serwist/sw.js", { scope: "/", type: "module" })
      .catch((e) => console.warn("Service worker not registered", e));
  }, []);

  useEffect(() => {
    (async () => {
      const last = Number(localStorage.getItem(COOKIE_KEPT_AT) ?? 0);
      if (Date.now() - last < DAY_MS || !navigator.onLine) return;
      // getSession() first: it finishes any token refresh, so the server never
      // writes back an older cookie than the one the browser just saved.
      const { data } = await createClient().auth.getSession();
      if (!data.session) return;
      await keepSessionCookie();
      localStorage.setItem(COOKIE_KEPT_AT, String(Date.now()));
    })().catch(() => undefined);
  }, []);

  return null;
}
