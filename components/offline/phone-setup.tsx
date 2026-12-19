"use client";

import { useLocale } from "next-intl";
import { useEffect } from "react";
import "@/lib/offline/install"; // listens for "this app can be installed"
import { keepPagesOffline } from "@/lib/offline/page-cache";
import { keepSessionCookie } from "@/lib/supabase/keep-session-cookie";

const COOKIE_KEPT_AT = "dp-cookie-kept-at";
/** After the page has settled, so it never competes with what's on screen. */
const SETTLE_MS = 3_000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Once per page load: the service worker, the page shown without signal, and a
 * daily session cookie renewal.
 */
export function PhoneSetup() {
  const locale = useLocale();

  useEffect(() => {
    // Production only, so `npm run dev` never serves kept files.
    if (process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker
      ?.register("/serwist/sw.js", { scope: "/", type: "module" })
      .catch((e) => console.warn("Service worker not registered", e));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(
      () =>
        void keepPagesOffline([`/${locale}/offline`]).catch(() => undefined),
      SETTLE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [locale]);

  useEffect(() => {
    const renew = async () => {
      // Nobody is signed in here: nothing to renew, and nothing to load.
      if (!document.cookie.includes("-auth-token")) return;
      const last = Number(localStorage.getItem(COOKIE_KEPT_AT) ?? 0);
      if (Date.now() - last < DAY_MS || !navigator.onLine) return;
      // Loaded only now: it is the biggest file on pages that don't need it.
      const { createClient } = await import("@/lib/supabase/client");
      // getSession() first: it finishes any token refresh, so the server never
      // writes back an older cookie than the one the browser just saved.
      const { data } = await createClient().auth.getSession();
      if (!data.session) return;
      await keepSessionCookie();
      localStorage.setItem(COOKIE_KEPT_AT, String(Date.now()));
    };
    const timer = window.setTimeout(
      () => void renew().catch(() => undefined),
      SETTLE_MS,
    );
    return () => window.clearTimeout(timer);
  }, []);

  return null;
}
