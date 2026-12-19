/**
 * File type from the file's own first bytes. The type a browser claims is never
 * trusted for something we store.
 */
const ascii = (b: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...b.slice(from, to));

export type MediaType = { mime: string; ext: string };

export function sniffImage(b: Uint8Array): MediaType | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    return { mime: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x89 && ascii(b, 1, 4) === "PNG")
    return { mime: "image/png", ext: "png" };
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP")
    return { mime: "image/webp", ext: "webp" };
  return null;
}

export function sniffAudio(b: Uint8Array): MediaType | null {
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3)
    return { mime: "audio/webm", ext: "webm" };
  if (ascii(b, 4, 8) === "ftyp") return { mime: "audio/mp4", ext: "m4a" };
  if (ascii(b, 0, 4) === "OggS") return { mime: "audio/ogg", ext: "ogg" };
  return null;
}
