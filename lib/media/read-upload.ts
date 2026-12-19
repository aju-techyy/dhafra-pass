import type { MediaType } from "./sniff";

export type Upload = MediaType & { bytes: Uint8Array };

/** null = no file sent; "bad" = too big or not a type we accept. */
export async function readUpload(
  file: FormDataEntryValue | null,
  maxBytes: number,
  sniff: (bytes: Uint8Array) => MediaType | null,
): Promise<Upload | null | "bad"> {
  if (file === null) return null;
  if (!(file instanceof Blob) || file.size > maxBytes) return "bad";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  return type ? { ...type, bytes } : "bad";
}
