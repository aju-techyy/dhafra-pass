/// <reference lib="webworker" />
import {
  CacheableResponsePlugin,
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  Serwist,
  type SerwistPlugin,
} from "serwist";
import {
  isAppPage,
  isHostPage,
  isOfflinePage,
  offlineFallback,
  offlineNotice,
  PAGES_CACHE,
  pageKey,
  STATIC_CACHE,
} from "../lib/offline/offline-pages";

/**
 * Service worker: lets the host stamp screen and the visitor's passport open
 * with no signal. Pages always come from the network when there is one; the
 * kept copy is only a fallback. API calls are never touched, and pages that need
 * signal (messages, admin, ...) are never kept: without it they lead to the kept
 * "You're offline" page.
 */
const onlyOk = new CacheableResponsePlugin({ statuses: [200] });

const samePageKey: SerwistPlugin = {
  cacheKeyWillBeUsed: async ({ request }) => pageKey(new URL(request.url)),
};

const pageOptions = {
  cacheName: PAGES_CACHE,
  matchOptions: { ignoreVary: true },
  plugins: [samePageKey, onlyOk],
};
const visitorPages = new NetworkFirst(pageOptions);
const hostPages = new NetworkFirst({
  ...pageOptions,
  networkTimeoutSeconds: 4,
});

async function openKeptPage(url: URL): Promise<Response> {
  const cache = await caches.open(PAGES_CACHE);
  const kept = (await cache.keys()).map((r) => new URL(r.url));
  const target = offlineFallback(url, kept) ?? offlineNotice(url, kept);
  return target
    ? Response.redirect(new URL(target, url.origin).toString(), 302)
    : Response.error();
}

const serwist = new Serwist({
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      // File names change with their content, so a kept copy is never stale.
      matcher: ({ url, sameOrigin }) =>
        sameOrigin && url.pathname.startsWith("/_next/static/"),
      handler: new CacheFirst({
        cacheName: STATIC_CACHE,
        plugins: [
          onlyOk,
          new ExpirationPlugin({
            maxEntries: 400,
            maxAgeSeconds: 60 * 24 * 60 * 60,
          }),
        ],
      }),
    },
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin && request.mode === "navigate" && isAppPage(url.pathname),
      handler: async ({ event, request, url }) => {
        try {
          if (isHostPage(url.pathname))
            return await hostPages.handle({ event, request });
          if (isOfflinePage(url.pathname))
            return await visitorPages.handle({ event, request });
          return await fetch(request);
        } catch {
          return openKeptPage(url);
        }
      },
    },
  ],
});

serwist.addEventListeners();
