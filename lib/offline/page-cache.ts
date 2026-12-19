"use client";

import { pageKey, PAGES_CACHE, STATIC_CACHE } from "./offline-pages";

const ASSET_RE = /\/_next\/static\/[^"'\\\s)<>]+/g;

/** Resolves once the service worker controls this page (false if unsupported). */
async function serviceWorkerReady(): Promise<boolean> {
  if (!("serviceWorker" in navigator) || !("caches" in window)) return false;
  // Without a registration (e.g. `npm run dev`), `ready` would never resolve.
  if (!(await navigator.serviceWorker.getRegistration())) return false;
  await navigator.serviceWorker.ready;
  return true;
}

/**
 * Saves pages, with the scripts and styles they need, so they open without
 * signal even if they were never opened before. True if every page was saved.
 */
export async function keepPagesOffline(paths: string[]): Promise<boolean> {
  if (!(await serviceWorkerReady())) return false;
  const [pages, files] = await Promise.all([
    caches.open(PAGES_CACHE),
    caches.open(STATIC_CACHE),
  ]);
  const results = await Promise.all(
    paths.map(async (path) => {
      const url = new URL(path, window.location.origin);
      const res = await fetch(url, { headers: { Accept: "text/html" } });
      // Redirected = not allowed to see this page; never keep that.
      if (!res.ok || res.redirected) return false;
      const html = await res.clone().text();
      const assets = [...new Set(html.match(ASSET_RE) ?? [])];
      await Promise.all(
        assets.map(async (asset) => {
          if (await files.match(asset)) return;
          const file = await fetch(asset);
          if (file.ok) await files.put(asset, file);
        }),
      );
      await pages.put(pageKey(url), res);
      return true;
    }),
  );
  await keepUsedFonts(files);
  return results.every(Boolean);
}

/** Fonts are named in the styles, not in the page: keep the ones in use here. */
async function keepUsedFonts(files: Cache): Promise<void> {
  const fonts = performance
    .getEntriesByType("resource")
    .map((r) => new URL(r.name))
    .filter(
      (u) =>
        u.origin === window.location.origin &&
        /^\/_next\/static\/.*\.woff2$/.test(u.pathname),
    );
  await Promise.all(
    fonts.map(async ({ href }) => {
      if (await files.match(href)) return;
      const file = await fetch(href).catch(() => null);
      if (file?.ok) await files.put(href, file);
    }),
  );
}

/** Pages show personal data: forget them when this phone changes account. */
export async function forgetOfflinePages(): Promise<void> {
  if ("caches" in window) await caches.delete(PAGES_CACHE);
}
