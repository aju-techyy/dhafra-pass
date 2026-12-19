import "server-only";

import { getViewer, type Viewer } from "./viewer";

/**
 * Every admin page, data function and action checks the role ITSELF, with one of
 * these. The admin layout is not protection: Next.js can send a page's data
 * without it, and server actions are public endpoints.
 * Tested for every one of them in admin-access.test.ts.
 */

/** For data functions and actions: throws unless the user is an admin. */
export async function requireAdmin(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "admin") throw new Error("Not authorised");
  return viewer;
}

/** For pages: `if (!(await isAdmin())) return null;` (the layout explains why). */
export async function isAdmin(): Promise<boolean> {
  return (await getViewer())?.role === "admin";
}
