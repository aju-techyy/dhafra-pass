"use client";

/** Calls a server action; a lost connection becomes an error code, not a crash. */
export async function attempt<T>(
  action: () => Promise<T>,
): Promise<T | { ok: false; error: "network" }> {
  try {
    return await action();
  } catch {
    return { ok: false, error: "network" };
  }
}
