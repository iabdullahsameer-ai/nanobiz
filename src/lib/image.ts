"use client";

/** Shrinks a photo in the browser to WebP, longest side 1600px, aiming under ~400KB. */
export async function compressImage(file: File, maxSide = 1600, maxBytes = 1.8 * 1024 * 1024): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  for (const quality of [0.8, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", quality));
    if (blob && blob.type === "image/webp" && blob.size <= maxBytes) return blob;
  }
  // Older browsers without WebP encoding fall back to JPEG
  const jpeg = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.7));
  if (!jpeg || jpeg.size > maxBytes) throw new Error("too big");
  return jpeg;
}
