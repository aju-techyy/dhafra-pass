// "Keep your passport" methods that are set up in Supabase. Each one is shown
// only when its flag is "true", so there is never a button that can't work.

export const keepOptions = {
  /** Needs an SMTP provider and the two email templates (see README). */
  email: process.env.NEXT_PUBLIC_EMAIL_LINK_ENABLED === "true",
  /** Needs the Google provider and manual linking (see README). */
  google: process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true",
};

export const canKeepPassport = keepOptions.email || keepOptions.google;

/** Set in the browser that asks for a link; see app/api/auth/callback. */
export const KEEP_COOKIE = "dp_keep";
