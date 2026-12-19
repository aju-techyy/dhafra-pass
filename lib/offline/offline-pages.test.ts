import { describe, expect, it } from "vitest";
import {
  isAppPage,
  isHostPage,
  isOfflinePage,
  offlineFallback,
  offlineNotice,
  pageKey,
} from "./offline-pages";

const O = "https://app.test";
const u = (path: string) => new URL(path, O);
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("offline pages", () => {
  it("keeps the core pages only", () => {
    expect(isOfflinePage("/en/host/stamp")).toBe(true);
    expect(isOfflinePage("/ar/passport")).toBe(true);
    expect(isOfflinePage("/en/admin/hosts")).toBe(false);
    expect(isOfflinePage("/en/host/pair/abc")).toBe(false);
    expect(isOfflinePage("/en/me")).toBe(false);
    expect(isOfflinePage("/en/me/code")).toBe(true);
    expect(isOfflinePage("/en/host/scan")).toBe(false);
    expect(isHostPage("/en/host")).toBe(true);
    expect(isHostPage("/en/passport")).toBe(false);
  });

  it("separates hosts but ignores other query strings", () => {
    expect(pageKey(u(`/en/host/stamp?h=${A}&x=1`))).toBe(
      `${O}/en/host/stamp?h=${A}`,
    );
    expect(pageKey(u("/en/scan?p=DP1.abc"))).toBe(`${O}/en/scan`);
  });
});

describe("offlineFallback", () => {
  it("opens the host home or the passport from the start page", () => {
    expect(offlineFallback(u("/"), [u("/en/passport")])).toBe("/en/passport");
    expect(
      offlineFallback(u("/en"), [u("/en/passport"), u(`/en/host?h=${A}`)]),
    ).toBe(`/en/host?h=${A}`);
  });

  it("uses the other language when that's the kept copy", () => {
    expect(offlineFallback(u("/ar/passport"), [u("/en/passport")])).toBe(
      "/en/passport",
    );
    expect(
      offlineFallback(u("/ar"), [u("/en/passport"), u("/ar/passport")]),
    ).toBe("/ar/passport");
  });

  it("never opens a different host's stamp", () => {
    const kept = [u(`/en/host/stamp?h=${A}`)];
    expect(offlineFallback(u(`/en/host/stamp?h=${B}`), kept)).toBeNull();
    expect(offlineFallback(u(`/ar/host/stamp?h=${A}`), kept)).toBe(
      `/en/host/stamp?h=${A}`,
    );
    expect(offlineFallback(u("/en/host/stamp"), kept)).toBe(
      `/en/host/stamp?h=${A}`,
    );
  });

  it("sends a camera-scanned stamp link to the scan page", () => {
    expect(offlineFallback(u("/s/DP1.abc.1.xyz"), [u("/ar/scan")])).toBe(
      "/ar/scan?p=DP1.abc.1.xyz",
    );
    expect(offlineFallback(u("/s/DP1.abc.1.xyz"), [])).toBeNull();
  });

  it("returns null when nothing useful is kept", () => {
    expect(offlineFallback(u("/en/people"), [u("/en/passport")])).toBeNull();
  });
});

describe("offlineNotice", () => {
  const kept = [u("/en/passport"), u("/en/offline"), u("/ar/offline")];

  it("explains in the right language, and remembers the page", () => {
    expect(offlineNotice(u("/ar/messages"), kept)).toBe(
      "/ar/offline?from=%2Far%2Fmessages",
    );
    expect(offlineNotice(u(`/en/host/scan?h=${A}`), kept)).toBe(
      `/en/offline?from=${encodeURIComponent(`/en/host/scan?h=${A}`)}`,
    );
    expect(offlineNotice(u("/people/x"), kept)).toMatch(/^\/en\/offline\?/);
  });

  it("never leads to itself or to a page that isn't there", () => {
    expect(offlineNotice(u("/en/offline?from=/en"), kept)).toBeNull();
    expect(offlineNotice(u("/en/me"), [u("/en/passport")])).toBeNull();
  });

  it("is for pages only", () => {
    expect(isAppPage("/en/admin/hosts")).toBe(true);
    expect(isAppPage("/api/auth/callback")).toBe(false);
    expect(isAppPage("/serwist/sw.js")).toBe(false);
  });
});
