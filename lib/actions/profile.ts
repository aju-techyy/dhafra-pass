"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { FLIPS_TEXT } from "@/lib/validation";

const nameSchema = z
  .string()
  .transform((s) =>
    s
      .normalize("NFC")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(FLIPS_TEXT, "")
      .replace(/\s+/g, " ")
      .trim(),
  )
  .pipe(z.string().min(1).max(40));

export type SetNameResult =
  { ok: true } | { ok: false; error: "invalid_name" | "no_session" | "failed" };

/** Sets the signed-in user's display name (RLS: own row, display_name column only). */
export async function setDisplayName(raw: unknown): Promise<SetNameResult> {
  const parsed = nameSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_name" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "no_session" };

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data })
    .eq("id", user.id);
  if (error) return { ok: false, error: "failed" };
  return { ok: true };
}

const interestsSchema = z.array(z.uuid()).max(12);

/** Categories the visitor likes; only used to order /discover (RLS: own row). */
export async function saveInterests(raw: unknown): Promise<{ ok: boolean }> {
  const parsed = interestsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  const { error } = await supabase
    .from("profiles")
    .update({ interests: [...new Set(parsed.data)] })
    .eq("id", user.id);
  return { ok: !error };
}
