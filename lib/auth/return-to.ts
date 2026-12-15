/**
 * The ONE shared returnTo validator (BUILD_SPEC §2.1). Used by the proxy,
 * admin login and host pairing. Keeps path + query string; blocks open
 * redirects.
 */
export function safeReturnTo(
  value: string | null | undefined,
  fallback = "/",
): string {
  if (typeof value !== "string" || value.length === 0) return fallback;
  if (value.length > 2048) return fallback;
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//")) return fallback;
  if (value.includes("\\")) return fallback;
  // Control characters (incl. tab/newline, which browsers strip) are never valid here.
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
  return value;
}
