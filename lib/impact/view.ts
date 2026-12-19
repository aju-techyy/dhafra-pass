/** ?data=real or ?data=sample; anything else lets the board choose. */
export function readView(data: string | string[] | undefined): boolean | null {
  if (data === "sample") return true;
  if (data === "real") return false;
  return null;
}
