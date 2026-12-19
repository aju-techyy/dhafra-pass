"use client";

const SIZE = 800;

/**
 * Square, at most 800 px, JPEG. Keeps uploads small on weak signal, and drops
 * hidden photo data such as the place it was taken. Null if it isn't a picture.
 */
export async function resizePhoto(file: File): Promise<Blob | null> {
  try {
    const image = await createImageBitmap(file);
    const side = Math.min(image.width, image.height);
    const size = Math.min(side, SIZE);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
    image.close();
    return await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
  } catch {
    return null;
  }
}
