"use client";

/** Saves text as a CSV file. The mark at the start makes Excel read Arabic. */
export function downloadCsv(fileName: string, text: string): void {
  const url = URL.createObjectURL(
    new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  // Some browsers read the file a moment later.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
