"use client";

import { openDB, type IDBPDatabase } from "idb";
import { useEffect, useState } from "react";
import { parsePayload } from "@/lib/crypto/stamp-code";
import { dubaiDay } from "@/lib/time/dubai";

// Scans made without signal wait here (BUILD_SPEC §3.5) until they can be sent.

export type QueuedClaim = {
  /** "<host short id>:<day>": one stamp per host per day, so one entry too. */
  id: string;
  payload: string;
  scannedAt: number;
  status: "waiting" | "failed";
  error?: string;
};

const DB_NAME = "dhafra-pass-queue";
const STORE = "claims";
const CHANGED = "dp-queue-changed";

let dbPromise: Promise<IDBPDatabase> | null = null;

function db() {
  dbPromise ??= openDB(DB_NAME, 1, {
    upgrade(database) {
      database.createObjectStore(STORE, { keyPath: "id" });
    },
  });
  return dbPromise;
}

function changed() {
  window.dispatchEvent(new Event(CHANGED));
}

export async function queueClaim(
  payload: string,
  scannedAt: number,
): Promise<void> {
  const parsed = parsePayload(payload);
  if (!parsed) throw new Error("queueClaim: not a stamp code");
  const id = `${parsed.shortId}:${dubaiDay(scannedAt)}`;
  const store = await db();
  const existing = (await store.get(STORE, id)) as QueuedClaim | undefined;
  if (existing?.status === "waiting") return;
  const claim: QueuedClaim = { id, payload, scannedAt, status: "waiting" };
  await store.put(STORE, claim);
  changed();
}

/** Oldest scan first. */
export async function listClaims(): Promise<QueuedClaim[]> {
  const all = (await (await db()).getAll(STORE)) as QueuedClaim[];
  return all.sort((a, b) => a.scannedAt - b.scannedAt);
}

export async function removeClaim(id: string): Promise<void> {
  await (await db()).delete(STORE, id);
  changed();
}

export async function failClaim(
  claim: QueuedClaim,
  error: string,
): Promise<void> {
  const failed: QueuedClaim = { ...claim, status: "failed", error };
  await (await db()).put(STORE, failed);
  changed();
}

export async function clearClaims(): Promise<void> {
  await (await db()).clear(STORE);
  changed();
}

/** Live list of queued scans. Empty on the server and while loading. */
export function useQueuedClaims(): QueuedClaim[] {
  const [claims, setClaims] = useState<QueuedClaim[]>([]);
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      listClaims()
        .then((list) => !cancelled && setClaims(list))
        .catch(() => undefined); // storage blocked (private mode): nothing queued
    load();
    window.addEventListener(CHANGED, load);
    return () => {
      cancelled = true;
      window.removeEventListener(CHANGED, load);
    };
  }, []);
  return claims;
}
