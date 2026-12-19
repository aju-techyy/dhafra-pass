import "server-only";

import { getViewer, type Viewer } from "./viewer";

/**
 * For following and messaging hosts: only a visitor's passport may do it, never
 * a host phone or an organiser. Tested for all of them in visitor-access.test.ts.
 */
export async function requireVisitor(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "visitor") throw new Error("Not authorised");
  return viewer;
}
