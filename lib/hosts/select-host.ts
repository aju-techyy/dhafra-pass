import { z } from "zod";

/** Picks the host from ?h=<id> if this device manages it, else the first one. */
export function selectHost<T extends { id: string }>(
  hosts: T[],
  requested: unknown,
): T | null {
  const id = z.uuid().safeParse(requested);
  if (id.success) {
    const match = hosts.find((h) => h.id === id.data);
    if (match) return match;
  }
  return hosts[0] ?? null;
}
