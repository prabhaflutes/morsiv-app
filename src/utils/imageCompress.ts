/**
 * Guaranteed client-side canvas image compressor so avatars (<= 70KB) and
 * feed post images (<= 250KB) safely fit inside Firestore's 1MB document limit
 * on Firebase's free Spark plan without Firebase Storage billing.
 */

export async function compressImageFile(
  file: File,
  opts: { maxDimension: number; maxBytes: number }
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error('Unsupported image format. Please choose a JPG, PNG, or WebP image.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is unavailable in this browser.');

  const scale = Math.min(1, opts.maxDimension / Math.max(img.width, img.height));
  let width = Math.max(1, Math.round(img.width * scale));
  let height = Math.max(1, Math.round(img.height * scale));

  const approxBytes = (url: string) => {
    const comma = url.indexOf(',');
    if (comma === -1) return url.length;
    return Math.ceil(((url.length - comma - 1) * 3) / 4);
  };

  const tryEncode = (w: number, h: number, mime: string, quality: number) => {
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL(mime, quality);
  };

  const mimes = ['image/webp', 'image/jpeg'];
  const qualities = [0.82, 0.72, 0.62, 0.52, 0.42, 0.34, 0.26];

  for (let pass = 0; pass < 6; pass++) {
    for (const mime of mimes) {
      for (const q of qualities) {
        const out = tryEncode(width, height, mime, q);
        if (approxBytes(out) <= opts.maxBytes) {
          return out;
        }
      }
    }
    width = Math.max(96, Math.round(width * 0.74));
    height = Math.max(96, Math.round(height * 0.74));
  }

  const finalUrl = tryEncode(Math.min(width, 220), Math.min(height, 220), 'image/jpeg', 0.25);
  if (approxBytes(finalUrl) > opts.maxBytes) {
    throw new Error('This image is too complex to compress safely. Please try another photo.');
  }
  return finalUrl;
}

export function estimateDataUrlKB(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return 0;
  return Math.round((((dataUrl.length - comma - 1) * 3) / 4) / 1024);
}
