// Shared by the browser (checks before sending) and the server (checks again).
// Vercel accepts at most 4.5 MB per request; next.config.ts allows 4 MB.
export const MAX_PHOTO_BYTES = 2_000_000;
export const MAX_AUDIO_BYTES = 3_700_000;
export const MAX_VOICE_NOTE_S = 180;
