import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Flashlight, Image as ImageIcon, RefreshCw, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { hapticSuccess } from '../../utils/haptics';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
}

function parseMorsivQrPayload(raw: string): {
  uid?: string;
  username?: string;
  numericId?: string;
} | null {
  const clean = raw.trim();
  if (!clean) return null;

  // morsiv://user/{uid}?u={username}&id={shortId}
  if (clean.startsWith('morsiv://user/')) {
    try {
      const url = new URL(clean);
      const uid = url.pathname.replace(/^\/+/, '');
      const username = url.searchParams.get('u') ?? undefined;
      const numericId = url.searchParams.get('id') ?? undefined;
      if (uid || username || numericId) return { uid, username, numericId };
    } catch {
      const match = clean.match(/^morsiv:\/\/user\/([^?]+)/);
      if (match) return { uid: match[1] };
    }
  }

  // Web URL https://morsiv-app.vercel.app/?share=user:{uid} or /u/{username}-{id}
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    try {
      const url = new URL(clean);
      const share = url.searchParams.get('share');
      if (share?.startsWith('user:')) {
        return { uid: share.slice(5) };
      }
      const pathMatch = url.pathname.match(/\/u\/([a-z0-9_.]+)(?:-(\d{6}))?/i);
      if (pathMatch) {
        return { username: pathMatch[1].toLowerCase(), numericId: pathMatch[2] };
      }
    } catch {
      // Fall through
    }
  }

  // JSON payload
  if (clean.startsWith('{') && clean.endsWith('}')) {
    try {
      const obj = JSON.parse(clean) as { uid?: string; username?: string; u?: string; numericId?: string; id?: string };
      return {
        uid: obj.uid,
        username: (obj.username ?? obj.u)?.toLowerCase().replace(/^@/, ''),
        numericId: (obj.numericId ?? obj.id)?.replace(/^#/, ''),
      };
    } catch {
      // Fall through
    }
  }

  // Raw 6-digit #ID
  const digitsOnly = clean.replace(/^#/, '');
  if (/^\d{6}$/.test(digitsOnly)) {
    return { numericId: digitsOnly };
  }

  // Raw @username
  const handle = clean.replace(/^@/, '').toLowerCase();
  if (/^[a-z0-9_.]{3,20}$/.test(handle)) {
    return { username: handle };
  }

  return null;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({ open, onClose }) => {
  const { state, openUserProfile, showToast } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const handledRef = useRef(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const handleDecoded = useCallback(
    (raw: string) => {
      if (handledRef.current) return;
      const parsed = parseMorsivQrPayload(raw);
      if (!parsed) {
        showToast('Not a valid Morsiv QR code.', 'gold');
        return;
      }

      const found = state.users.find(
        (u) =>
          (parsed.uid && u.id === parsed.uid) ||
          (parsed.username && u.username.toLowerCase() === parsed.username.toLowerCase()) ||
          (parsed.numericId && u.numericId === parsed.numericId)
      );

      if (
        parsed.uid === state.currentUser?.id ||
        parsed.username === state.currentUser?.username.toLowerCase() ||
        parsed.numericId === state.currentUser?.numericId
      ) {
        handledRef.current = true;
        hapticSuccess();
        stopCamera();
        onClose();
        showToast("That's your own Morsiv QR card!");
        return;
      }

      if (!found) {
        showToast('User not found on Morsiv yet. Try searching by #ID.', 'gold');
        return;
      }

      handledRef.current = true;
      hapticSuccess();
      stopCamera();
      onClose();
      openUserProfile(found.id);
    },
    [state.users, state.currentUser, stopCamera, onClose, openUserProfile, showToast]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    handledRef.current = false;
    setCameraError(null);

    let cancelled = false;

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError('Camera unavailable. Use "Scan from Gallery" below.');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        const caps = videoTrack?.getCapabilities?.() as MediaTrackCapabilities & {
          torch?: boolean;
        };
        setTorchSupported(Boolean(caps?.torch));

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        const tick = () => {
          if (cancelled || handledRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const result = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (result?.data) {
                handleDecoded(result.data);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        setCameraError('Camera permission denied. You can still scan a QR screenshot from Gallery.');
      }
    };

    start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, facingMode, handleDecoded, stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      showToast('Flashlight unavailable on this camera.', 'slate');
    }
  };

  const handleGalleryPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (code?.data) {
          handleDecoded(code.data);
        } else {
          showToast('No QR code detected in that image.', 'gold');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-slate-950 text-white animate-fade-in">
      {/* Top Bar */}
      <div className="safe-top flex items-center justify-between px-4 pb-3">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onClose();
          }}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-md"
          aria-label="Close scanner"
        >
          <X className="h-5 w-5" />
        </button>
        <h2 className="text-sm font-extrabold">Scan Morsiv QR</h2>
        <div className="flex items-center gap-2">
          {torchSupported && (
            <button
              type="button"
              onClick={toggleTorch}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md ${
                torchOn ? 'bg-amber-400 text-slate-900' : 'bg-white/15 text-white'
              }`}
              aria-label="Toggle flashlight"
            >
              <Flashlight className="h-4.5 w-4.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setFacingMode((f) => (f === 'environment' ? 'user' : 'environment'))}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-md"
            aria-label="Flip camera"
          >
            <RefreshCw className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* Camera Viewfinder */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          muted
          playsInline
          className="h-full w-full object-cover"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Viewfinder Frame */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/35">
          <div className="relative h-64 w-64 rounded-3xl bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
            <span className="absolute left-0 top-0 h-10 w-10 rounded-tl-3xl border-l-4 border-t-4 border-[#0EA5A4]" />
            <span className="absolute right-0 top-0 h-10 w-10 rounded-tr-3xl border-r-4 border-t-4 border-[#0EA5A4]" />
            <span className="absolute bottom-0 left-0 h-10 w-10 rounded-bl-3xl border-b-4 border-l-4 border-[#0EA5A4]" />
            <span className="absolute bottom-0 right-0 h-10 w-10 rounded-br-3xl border-b-4 border-r-4 border-[#0EA5A4]" />
            <div className="absolute left-4 right-4 top-1/2 h-0.5 animate-pulse bg-[#0EA5A4] shadow-[0_0_12px_#0EA5A4]" />
          </div>
          <p className="mt-5 px-6 text-center text-xs font-medium text-white/85">
            {cameraError ?? 'Align a friend’s Morsiv QR code inside the frame'}
          </p>
        </div>
      </div>

      {/* Bottom Gallery Button */}
      <div className="safe-bottom bg-slate-950/90 px-5 pt-4">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3.5 text-sm font-bold text-white shadow-lg"
        >
          <ImageIcon className="h-4.5 w-4.5" />
          Scan from Gallery
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleGalleryPick}
          className="hidden"
        />
      </div>
    </div>
  );
};
