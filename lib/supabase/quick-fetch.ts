import "server-only";

/** A healthy read from the database next door takes well under a second. */
export const READ_LIMIT_MS = 2_500;

/**
 * Server requests to Supabase that don't wait on a lost connection. Node waits
 * 10 seconds for a connection that never opens, and the client then pauses before
 * trying again, so one lost connection made a stamp take over 11 seconds. Reads
 * now get 2.5 seconds, then one new try. Writes are never sent twice.
 */
export const quickFetch: typeof fetch = async (input, init) => {
  const method = (init?.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") return fetch(input, init);

  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), READ_LIMIT_MS);
  const signal = init?.signal
    ? AbortSignal.any([init.signal, limit.signal])
    : limit.signal;
  try {
    return await fetch(input, { ...init, signal });
  } catch (e) {
    if (!limit.signal.aborted || init?.signal?.aborted) throw e;
    return fetch(input, init);
  } finally {
    clearTimeout(timer);
  }
};
