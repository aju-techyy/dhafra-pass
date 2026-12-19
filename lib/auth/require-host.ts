import "server-only";

import { z } from "zod";
import { one } from "@/lib/data/mappers";
import { createClient } from "@/lib/supabase/server";
import { getViewer, type Viewer } from "./viewer";

/**
 * The same rule as for admins (require-admin.ts): every host page, data function
 * and action checks the caller ITSELF. Anything about one host also checks that
 * this phone manages that host. Tested for all of them in host-access.test.ts.
 */

/** For pages: `if (!(await isHost())) return null;` */
export async function isHost(): Promise<boolean> {
  return (await getViewer())?.role === "host";
}

export async function requireHost(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "host") throw new Error("Not authorised");
  return viewer;
}

export type HostAccess = {
  viewer: Viewer;
  host: { id: string; approved: boolean; isSample: boolean };
};

/** `input` is a host id, or an object or form with a `hostId`. */
export async function requireManagedHost(input: unknown): Promise<HostAccess> {
  const viewer = await requireHost();
  const raw =
    input instanceof FormData
      ? input.get("hostId")
      : input && typeof input === "object"
        ? (input as { hostId?: unknown }).hostId
        : input;
  const id = z.uuid().safeParse(raw);
  if (!id.success) throw new Error("Not authorised");

  const supabase = await createClient();
  const { data } = await supabase
    .from("host_managers")
    .select("host:hosts(id, status, is_sample)")
    .eq("user_id", viewer.userId)
    .eq("host_id", id.data)
    .maybeSingle();
  const host = one(data?.host);
  if (!host) throw new Error("Not authorised");
  return {
    viewer,
    host: {
      id: String(host.id),
      approved: host.status === "approved",
      isSample: host.is_sample === true,
    },
  };
}
