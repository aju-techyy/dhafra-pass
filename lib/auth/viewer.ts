import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Role = "visitor" | "host" | "admin";

export type Viewer = {
  userId: string;
  isAnonymous: boolean;
  /** Only for kept passports and admins. */
  email: string | null;
  role: Role;
  displayName: string | null;
};

/**
 * The signed-in user and their profile, verified with getUser() (never trust
 * getSession() for access decisions). Cached per request.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, display_name")
    .eq("id", user.id)
    .maybeSingle();

  const role: Role =
    profile?.role === "admin" || profile?.role === "host"
      ? profile.role
      : "visitor";

  return {
    userId: user.id,
    isAnonymous: user.is_anonymous === true,
    email: user.email || null,
    role,
    displayName: profile?.display_name ?? null,
  };
});

/** Where each role lands after "/". */
export function homeFor(role: Role): "/passport" | "/host" | "/admin" {
  if (role === "admin") return "/admin";
  if (role === "host") return "/host";
  return "/passport";
}
