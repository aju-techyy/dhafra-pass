// Which pages the phone keeps for use without signal, and which kept page to
// open when the requested one isn't there. Pure, shared by the service worker
// (app/sw.ts) and the pages that fill the cache.

export const PAGES_CACHE = "dp-pages";
export const STATIC_CACHE = "dp-static";

const PAGE_RE =
  /^\/(en|ar)\/(host|host\/stamp|passport|scan|people|collections|achievements|me\/code|offline)$/;
const STAMP_LINK_RE = /^(?:\/(en|ar))?\/s\/([^/]+)$/;
const LOCALE_RE = /^\/(en|ar)(?=\/|$)/;

export function isOfflinePage(pathname: string): boolean {
  return PAGE_RE.test(pathname);
}

/** Host screens must open fast on weak signal, so they get a short timeout. */
export function isHostPage(pathname: string): boolean {
  return isOfflinePage(pathname) && pathname.includes("/host");
}

/** Any page of the app; never the API, whose answers must not be replaced. */
export function isAppPage(pathname: string): boolean {
  return !/^\/(api|_next|serwist)(\/|$)/.test(pathname);
}

/** One kept copy per page. Only host pages vary by query (?h=<host id>). */
export function pageKey(url: URL): string {
  const host = isHostPage(url.pathname) ? url.searchParams.get("h") : null;
  return (
    url.origin + url.pathname + (host ? `?h=${encodeURIComponent(host)}` : "")
  );
}

function split(pathname: string): { locale: string | null; rest: string } {
  const locale = LOCALE_RE.exec(pathname)?.[1] ?? null;
  return { locale, rest: locale ? pathname.slice(3) || "/" : pathname };
}

/**
 * No signal and no kept copy of `url`: the kept page to redirect to, or null.
 * `kept` are the URLs in the pages cache.
 */
export function offlineFallback(url: URL, kept: URL[]): string | null {
  const { locale, rest } = split(url.pathname);
  // Same language first.
  const pages = kept
    .map((u) => ({ url: u, ...split(u.pathname) }))
    .sort((a, b) => Number(b.locale === locale) - Number(a.locale === locale));
  const find = (path: string) => pages.find((p) => p.rest === path)?.url;
  const href = (u: URL | undefined) => (u ? u.pathname + u.search : null);

  // A stamp code opened with the phone's camera: hand it to the scan page,
  // which keeps it until there is signal.
  const link = STAMP_LINK_RE.exec(url.pathname);
  if (link) {
    const scan = find("/scan");
    return scan ? `${scan.pathname}?p=${link[2]}` : null;
  }

  if (rest === "/") return href(find("/host") ?? find("/passport"));

  if (rest === "/host" || rest === "/host/stamp") {
    const wanted = url.searchParams.get("h");
    // Never open another host's stamp in place of the one asked for.
    const match = pages.find(
      (p) =>
        p.rest === rest && (!wanted || p.url.searchParams.get("h") === wanted),
    );
    return href(match?.url);
  }

  return href(find(rest));
}

/** Nothing kept can stand in for `url`: the kept "You're offline" page, or null. */
export function offlineNotice(url: URL, kept: URL[]): string | null {
  const { locale, rest } = split(url.pathname);
  if (rest === "/offline") return null;
  const notices = kept.filter((u) => split(u.pathname).rest === "/offline");
  const page =
    notices.find((u) => split(u.pathname).locale === locale) ?? notices[0];
  if (!page) return null;
  return `${page.pathname}?from=${encodeURIComponent(url.pathname + url.search)}`;
}
