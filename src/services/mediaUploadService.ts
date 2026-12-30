import { compressImageFile } from '../utils/imageCompress';

export interface CloudinaryUploadResult {
  secureUrl: string;
  thumbnailUrl: string;
  resourceType: 'image' | 'video';
  durationSec?: number;
  aspectRatio?: number;
}

export function isCloudinaryConfigured(): boolean {
  const cloud = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined)?.trim();
  const preset = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined)?.trim();
  return Boolean(cloud && preset);
}

export function measureImageAspectRatio(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ratio = img.naturalHeight > 0 ? +(img.naturalWidth / img.naturalHeight).toFixed(4) : undefined;
      URL.revokeObjectURL(url);
      resolve(ratio);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
}

/**
 * Extracts a JPEG cover frame from a local video file via HTML5 <video> + <canvas>
 * while preserving the video's exact original aspect ratio.
 */
export function extractVideoThumbnail(
  file: File
): Promise<{ dataUrl: string; durationSec?: number; aspectRatio?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;

    let settled = false;
    const finish = (dataUrl: string, durationSec?: number, aspectRatio?: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve({ dataUrl, durationSec, aspectRatio });
    };

    const timer = window.setTimeout(() => finish('', undefined, undefined), 4500);

    video.onloadedmetadata = () => {
      const ratio =
        video.videoHeight > 0 ? +(video.videoWidth / video.videoHeight).toFixed(4) : undefined;
      const targetTime = Math.min(0.6, Math.max(0.05, (video.duration || 1) * 0.15));
      try {
        video.currentTime = targetTime;
      } catch {
        window.clearTimeout(timer);
        finish('', video.duration || undefined, ratio);
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      const ratio =
        video.videoHeight > 0 ? +(video.videoWidth / video.videoHeight).toFixed(4) : undefined;
      try {
        const canvas = document.createElement('canvas');
        const maxW = 720;
        const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
        canvas.width = Math.max(1, Math.round((video.videoWidth || 360) * scale));
        canvas.height = Math.max(1, Math.round((video.videoHeight || 640) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish('', video.duration || undefined, ratio);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        finish(dataUrl, video.duration ? Math.round(video.duration) : undefined, ratio);
      } catch {
        finish('', video.duration || undefined, ratio);
      }
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish('', undefined, undefined);
    };
  });
}

function uploadBlobToCloudinary(
  blob: Blob,
  filename: string,
  onProgress?: (pct: number) => void,
  resourceEndpoint: 'auto' | 'video' | 'raw' = 'auto'
): Promise<{
  secure_url: string;
  resource_type: string;
  duration?: number;
  width?: number;
  height?: number;
  public_id?: string;
  bytes?: number;
}> {
  const cloudName = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined)?.trim();
  const uploadPreset = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined)?.trim();
  if (!cloudName || !uploadPreset) {
    return Promise.reject(
      new Error(
        'Media uploads are not configured yet (missing VITE_CLOUDINARY_CLOUD_NAME or VITE_CLOUDINARY_UPLOAD_PRESET).'
      )
    );
  }

  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', blob, filename);
    formData.append('upload_preset', uploadPreset);

    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceEndpoint}/upload`
    );

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText) as {
          secure_url?: string;
          resource_type?: string;
          duration?: number;
          width?: number;
          height?: number;
          public_id?: string;
          bytes?: number;
          error?: { message?: string };
        };
        if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
          onProgress?.(100);
          resolve({
            secure_url: data.secure_url,
            resource_type: data.resource_type || resourceEndpoint,
            duration: data.duration,
            width: data.width,
            height: data.height,
            public_id: data.public_id,
            bytes: data.bytes,
          });
        } else {
          reject(new Error(data.error?.message || `Upload failed (${xhr.status}).`));
        }
      } catch {
        reject(new Error('Unexpected response from media upload server.'));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during media upload. Please retry.'));
    xhr.send(formData);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(',');
  const mime = header.match(/data:(.*?);/)?.[1] || 'image/jpeg';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Compresses images proportionally (maxDim = 1440, ZERO cropping) or extracts a video cover
 * thumbnail, then uploads directly to Cloudinary unsigned upload.
 */
export async function uploadMediaFile(
  file: File,
  opts?: { onProgress?: (pct: number) => void; extractedThumbDataUrl?: string }
): Promise<CloudinaryUploadResult> {
  const isVideo = file.type.startsWith('video/');

  if (isVideo) {
    const res = await uploadBlobToCloudinary(file, file.name || 'reel.mp4', opts?.onProgress);
    let thumbUrl = res.secure_url.replace(/\.[a-z0-9]+(\?.*)?$/i, '.jpg$1');
    if (opts?.extractedThumbDataUrl) {
      try {
        const thumbRes = await uploadBlobToCloudinary(
          dataUrlToBlob(opts.extractedThumbDataUrl),
          'cover.jpg'
        );
        thumbUrl = thumbRes.secure_url;
      } catch {
        // Fallback to Cloudinary automatic video JPG frame URL
      }
    }
    const aspectRatio =
      res.width && res.height ? +(res.width / res.height).toFixed(4) : undefined;
    return {
      secureUrl: res.secure_url,
      thumbnailUrl: thumbUrl,
      resourceType: 'video',
      durationSec: res.duration ? Math.round(res.duration) : undefined,
      aspectRatio,
    };
  }

  const localRatio = await measureImageAspectRatio(file);
  // Compress image proportionally (maxDim = 1440, NO cropping!)
  let blobToUpload: Blob = file;
  try {
    const compressedDataUrl = await compressImageFile(file, {
      maxDimension: 1440,
      maxBytes: 750 * 1024,
    });
    blobToUpload = dataUrlToBlob(compressedDataUrl);
  } catch {
    blobToUpload = file;
  }

  const res = await uploadBlobToCloudinary(
    blobToUpload,
    file.name || 'post.jpg',
    opts?.onProgress
  );
  const aspectRatio =
    res.width && res.height ? +(res.width / res.height).toFixed(4) : localRatio;
  return {
    secureUrl: res.secure_url,
    thumbnailUrl: res.secure_url,
    resourceType: 'image',
    aspectRatio,
  };
}

/**
 * Uploads any document (PDF, ZIP, DOC, TXT, etc.) via Cloudinary `/raw/upload`
 * (with fallback to `/auto/upload`).
 */
export async function uploadDocumentFile(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ url: string; name: string; size: number; mimeType: string }> {
  const filename = file.name || `file_${Date.now()}`;
  let res;
  try {
    res = await uploadBlobToCloudinary(file, filename, onProgress, 'raw');
  } catch {
    res = await uploadBlobToCloudinary(file, filename, onProgress, 'auto');
  }
  return {
    url: res.secure_url,
    name: filename,
    size: res.bytes ?? file.size,
    mimeType: file.type || 'application/octet-stream',
  };
}

/**
 * Uploads recorded voice notes to Cloudinary `/video/upload` (required for HTTP Range
 * streaming on Android WebViews) and transforms delivery URL to universal `.mp3` (`f_mp3`).
 */
export async function uploadVoiceNoteFile(
  blob: Blob,
  mimeType: string,
  onProgress?: (pct: number) => void
): Promise<{ url: string; durationSec?: number; mimeType: string }> {
  const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
  const filename = `voice_${Date.now()}.${ext}`;
  const res = await uploadBlobToCloudinary(blob, filename, onProgress, 'video');

  // Transform Cloudinary video/audio delivery URL to universal MP3 so BOTH sender and receiver play reliably
  let playableUrl = res.secure_url;
  if (playableUrl.includes('/video/upload/')) {
    playableUrl = playableUrl
      .replace('/video/upload/', '/video/upload/f_mp3/')
      .replace(/\.[a-z0-9]+(\?.*)?$/i, '.mp3$1');
    if (!/\.mp3(\?.*)?$/i.test(playableUrl)) {
      playableUrl = `${playableUrl}.mp3`;
    }
  }

  return {
    url: playableUrl,
    durationSec: res.duration ? Math.max(1, Math.round(res.duration)) : undefined,
    mimeType: 'audio/mpeg',
  };
}

