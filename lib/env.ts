// Public env values. They must be read with static `process.env.NEXT_PUBLIC_*`
// expressions so Next.js can inline them into the browser bundle.
// Never use non-null assertions on env vars: fail with a clear message instead.

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env.local and fill it in.`,
    );
  }
  return value;
}

export function publicSupabaseEnv() {
  return {
    url: required(
      "NEXT_PUBLIC_SUPABASE_URL",
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ),
    publishableKey: required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
  };
}

/** Base URL used inside QR codes (stamp and pairing links). */
export function appUrl(): string {
  const value = process.env.NEXT_PUBLIC_APP_URL;
  if (value) return value.replace(/\/+$/, "");
  if (typeof window !== "undefined") return window.location.origin;
  throw new Error("Missing environment variable NEXT_PUBLIC_APP_URL.");
}
