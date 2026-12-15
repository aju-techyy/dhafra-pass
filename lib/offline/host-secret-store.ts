"use client";

import { openDB, type IDBPDatabase } from "idb";

// The host's HMAC secret is kept on the device so the stamp code keeps
// rotating with no network (BUILD_SPEC §3.2). Only the paired device has it.

type HostSecretRecord = {
  hostId: string;
  shortId: string;
  secret: string;
  savedAt: number;
};

const DB_NAME = "dhafra-pass";
const STORE = "host-secrets";

let dbPromise: Promise<IDBPDatabase> | null = null;

function db() {
  dbPromise ??= openDB(DB_NAME, 1, {
    upgrade(database) {
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE, { keyPath: "hostId" });
      }
    },
  });
  return dbPromise;
}

export async function saveHostSecret(
  record: Omit<HostSecretRecord, "savedAt">,
): Promise<void> {
  await (await db()).put(STORE, { ...record, savedAt: Date.now() });
}

export async function loadHostSecret(
  hostId: string,
): Promise<HostSecretRecord | null> {
  return (
    ((await (await db()).get(STORE, hostId)) as HostSecretRecord | undefined) ??
    null
  );
}
