/**
 * Client-side canvas image compressor so avatars (<= 80KB) and feed photos
 * (<= 350KB) can be stored directly in Firestore on Firebase's free Spark plan
 * without requiring Firebase Storage billing.
 */

export async function compressImageFile(
  file: File,
  opts: { maxDimension: number; maxBytes: number }
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported image format. Please choose a JPG, PNG, or WebP file.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');

  const scale = Math.min(1, opts.maxDimension / Math.max(img.width, img.height));
  let width = Math.max(1, Math.round(img.width * scale));
  let height = Math.max(1, Math.round(img.height * scale));

  const tryEncode = (w: number, h: number, mime: string, quality: number) => {
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL(mime, quality);
  };

  const approxBytes = (url: string) => Math.ceil(((url.length - url.indexOf(',') - 1) * 3) / 4);

  // Prefer WebP with JPEG fallback for Safari/older browsers
  const mimes = ['image/webp', 'image/jpeg'];
  for (let shrink = 0; shrink < 4; shrink++) {
    for (const mime of mimes) {
      for (const q of [0.82, 0.68, 0.54, 0.42]) {
        const out = tryEncode(width, height, mime, q);
        if (approxBytes(out) <= opts.maxBytes) {
          return out;
        }
      }
    }
    width = Math.max(120, Math.round(width * 0.78));
    height = Math.max(120, Math.round(height * 0.78));
  }

  return tryEncode(width, height, 'image/jpeg', 0.36);
}

export function estimateDataUrlKB(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return 0;
  return Math.round((((dataUrl.length - comma - 1) * 3) / 4) / 1024);
}
