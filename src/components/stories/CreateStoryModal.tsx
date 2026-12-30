import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Flashlight,
  Globe,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Send,
  Trash2,
  Type,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { uploadMediaFile } from '../../services/mediaUploadService';
import { formatFirebaseError } from '../../utils/firebaseErrors';
import { AudienceModal } from '../modals/AudienceModal';
import type { AspectMode, Visibility } from '../../types';

const STORY_ASPECTS: AspectMode[] = ['original', '1:1', '4:5', '16:9'];
const ASPECT_LABELS: Record<AspectMode, string> = {
  original: 'Original',
  '1:1': '1:1',
  '4:5': '4:5',
  '16:9': '16:9',
};

const TEXT_BG_PRESETS = [
  { id: 'spruce', label: 'Spruce', style: 'linear-gradient(145deg, #0D6E68 0%, #1F9E92 100%)' },
  { id: 'terracotta', label: 'Terracotta', style: 'linear-gradient(145deg, #B85D43 0%, #DF9B78 100%)' },
  { id: 'cream', label: 'Warm Paper', style: 'linear-gradient(145deg, #F4EFE6 0%, #E5DBC8 100%)' },
  { id: 'twilight', label: 'Slate Dusk', style: 'linear-gradient(145deg, #1E293B 0%, #475569 100%)' },
  { id: 'gold', label: 'Sunlit Amber', style: 'linear-gradient(145deg, #C78916 0%, #EAB308 100%)' },
];

interface CreateStoryModalProps {
  open: boolean;
  onClose: () => void;
}

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({ open, onClose }) => {
  const { state, createStory, pushBackHandler, showToast } = useApp();
  const isPrivateAccount = Boolean(
    state.currentUser?.isPrivateProfile ?? state.currentUser?.settings?.privacy?.isPrivateProfile
  );

  const [mode, setMode] = useState<'image' | 'video' | 'text'>('image');
  const [facing, setFacing] = useState<'user' | 'environment'>('environment');
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);

  const [aspectMode, setAspectMode] = useState<AspectMode>('original');
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [textOverlay, setTextOverlay] = useState('');
  const [editingOverlay, setEditingOverlay] = useState(false);
  const [storyText, setStoryText] = useState('');
  const [bgPreset, setBgPreset] = useState(TEXT_BG_PRESETS[0]);
  const [visibility, setVisibility] = useState<Visibility>(isPrivateAccount ? 'friends' : 'public');
  const [allowedUids, setAllowedUids] = useState<string[]>([]);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stopCamera = useCallback(() => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    recorderRef.current = null;
    setRecording(false);
    setRecordSec(0);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
  }, []);

  // Open camera only when modal is open, mode is photo/video, and no media picked yet
  useEffect(() => {
    if (!open || mode === 'text' || previewUrl) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError(false);

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError(true);
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: mode === 'video',
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) setCameraError(true);
      }
    })();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, mode, facing, previewUrl, stopCamera]);

  // Reset state when opening / closing
  useEffect(() => {
    if (open) {
      setVisibility(isPrivateAccount ? 'friends' : 'public');
      setAspectMode('original');
      setAllowedUids([]);
      setProgress(0);
      return pushBackHandler(onClose);
    } else {
      stopCamera();
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      setPickedFile(null);
      setCaption('');
      setTextOverlay('');
      setEditingOverlay(false);
      setStoryText('');
    }
  }, [open, isPrivateAccount, stopCamera, pushBackHandler, onClose]);

  if (!open) return null;

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      showToast('Flash not available on this camera', 'slate');
    }
  };

  const handleCapturePhoto = () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (facing === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `story_${Date.now()}.jpg`, { type: 'image/jpeg' });
        stopCamera();
        setPickedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
      },
      'image/jpeg',
      0.92
    );
  };

  const handleToggleVideoRecord = () => {
    if (recording) {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      return;
    }
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      fileRef.current?.click();
      return;
    }
    try {
      chunksRef.current = [];
      const rec = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : undefined,
      });
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'video/webm' });
        if (blob.size > 0) {
          const file = new File([blob], `story_${Date.now()}.webm`, { type: blob.type });
          stopCamera();
          setPickedFile(file);
          setPreviewUrl(URL.createObjectURL(file));
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      setRecordSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSec((s) => {
          if (s + 1 >= 30) {
            if (recorderRef.current && recorderRef.current.state !== 'inactive') {
              recorderRef.current.stop();
            }
            return 30;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      fileRef.current?.click();
    }
  };

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.type.startsWith('video/')) {
      setMode('video');
      const checkVideo = document.createElement('video');
      checkVideo.preload = 'metadata';
      const checkUrl = URL.createObjectURL(file);
      checkVideo.src = checkUrl;
      checkVideo.onloadedmetadata = () => {
        URL.revokeObjectURL(checkUrl);
        if (checkVideo.duration > 31) {
          showToast('Video stories must be 30 seconds or shorter.', 'gold');
          return;
        }
        stopCamera();
        if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
        setPickedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
      };
      checkVideo.onerror = () => {
        URL.revokeObjectURL(checkUrl);
        stopCamera();
        if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
        setPickedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
      };
      return;
    }

    setMode('image');
    stopCamera();
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPickedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleDiscardPreview = () => {
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setPickedFile(null);
    setTextOverlay('');
    setEditingOverlay(false);
    setCaption('');
    setAspectMode('original');
  };

  const cycleAspect = () => {
    const idx = STORY_ASPECTS.indexOf(aspectMode);
    setAspectMode(STORY_ASPECTS[(idx + 1) % STORY_ASPECTS.length]);
  };

  const handlePublish = async () => {
    if (mode === 'text' && !storyText.trim()) {
      showToast('Write something for your text story.', 'slate');
      return;
    }
    if (mode !== 'text' && !pickedFile) return;

    setBusy(true);
    setProgress(0);
    try {
      let mediaUrl: string | undefined;
      let aspectRatio: number | undefined;
      if (mode !== 'text' && pickedFile) {
        const res = await uploadMediaFile(pickedFile, { onProgress: setProgress });
        mediaUrl = res.secureUrl;
        aspectRatio = res.aspectRatio;
      }

      await createStory({
        type: mode,
        mediaUrl,
        ...(aspectRatio ? { aspectRatio } : {}),
        aspectMode,
        text: mode === 'text' ? storyText.trim() : undefined,
        textOverlay: mode !== 'text' && textOverlay.trim() ? textOverlay.trim() : undefined,
        bgStyle: mode === 'text' ? bgPreset.style : undefined,
        caption: mode !== 'text' ? caption.trim() : undefined,
        visibility: visibility === 'private' ? 'friends' : visibility,
        allowedUids: visibility === 'specific' ? allowedUids : [],
      });
      onClose();
    } catch (err) {
      showToast(formatFirebaseError(err), 'slate');
    } finally {
      setBusy(false);
    }
  };

  const isLightPaper = bgPreset.id === 'cream';
  const AudIcon = visibility === 'public' ? Globe : visibility === 'specific' ? UserCheck : Users;
  const audLabel =
    visibility === 'public'
      ? 'Public'
      : visibility === 'specific'
        ? `${allowedUids.length} people`
        : 'Friends';

  const mediaFrameCls =
    aspectMode === '1:1'
      ? 'aspect-square w-full object-cover'
      : aspectMode === '4:5'
        ? 'aspect-[4/5] max-h-full w-full object-cover'
        : aspectMode === '16:9'
          ? 'aspect-video w-full object-cover'
          : 'max-h-full max-w-full object-contain';

  return (
    <>
      <div className="fixed inset-0 z-[75] flex flex-col bg-[#0A0A0C] text-white animate-fade-in">
        {/* Hidden unified file picker */}
        <input
          ref={fileRef}
          type="file"
          accept={mode === 'video' ? 'video/*' : 'image/*,video/*'}
          onChange={handlePickFile}
          className="hidden"
        />

        {/* Slim top upload progress bar */}
        {busy && mode !== 'text' && (
          <div className="absolute inset-x-0 top-0 z-40 h-1 bg-white/15">
            <div
              className="h-full bg-[#0EA5A4] transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {/* CASE A: Text Story Studio */}
        {mode === 'text' ? (
          <div
            className="flex flex-1 flex-col justify-between transition-colors duration-300"
            style={{ background: bgPreset.style }}
          >
            <div className="safe-top flex items-center justify-between px-4 pt-3 pb-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/25 backdrop-blur-md"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 rounded-full bg-black/25 p-1 backdrop-blur-md">
                {TEXT_BG_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setBgPreset(preset)}
                    className={`h-6 w-6 rounded-full border-2 transition ${
                      bgPreset.id === preset.id ? 'scale-110 border-white' : 'border-white/40'
                    }`}
                    style={{ background: preset.style }}
                    aria-label={preset.label}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setMode('image')}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/25 backdrop-blur-md"
                aria-label="Switch to camera"
              >
                <Camera className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-1 items-center justify-center px-8">
              <textarea
                rows={5}
                maxLength={220}
                autoFocus
                value={storyText}
                onChange={(e) => setStoryText(e.target.value)}
                placeholder="Type something..."
                className={`w-full resize-none bg-transparent text-center text-3xl font-extrabold leading-snug outline-none placeholder:opacity-60 ${
                  isLightPaper
                    ? 'text-[#1F2937] placeholder:text-slate-600'
                    : 'text-white placeholder:text-white/75'
                }`}
              />
            </div>

            <div className="safe-bottom flex items-center justify-between gap-3 px-4 pt-3 pb-5">
              <button
                type="button"
                onClick={() => setAudienceOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-black/30 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-md"
              >
                <AudIcon className="h-3.5 w-3.5" />
                {audLabel}
              </button>

              <button
                type="button"
                disabled={busy || !storyText.trim()}
                onClick={() => void handlePublish()}
                className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#0EA5A4] text-white shadow-xl transition active:scale-95 disabled:opacity-45"
                aria-label="Share story"
              >
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
              </button>
            </div>
          </div>
        ) : previewUrl ? (
          /* CASE B: Captured / Picked Media Preview Studio */
          <div className="relative flex flex-1 flex-col bg-[#0A0A0C]">
            {/* Ambient blurred fill behind uncut media */}
            {mode === 'image' && (
              <img
                src={previewUrl}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
              />
            )}

            {/* Floating Top Bar */}
            <div className="safe-top relative z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent px-4 pt-3 pb-4">
              <button
                type="button"
                onClick={handleDiscardPreview}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/40 backdrop-blur-md"
                aria-label="Back"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cycleAspect}
                  className="rounded-full bg-black/40 px-3 py-1.5 text-xs font-bold backdrop-blur-md"
                >
                  {ASPECT_LABELS[aspectMode]}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingOverlay((v) => !v)}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-md ${
                    editingOverlay || textOverlay ? 'bg-[#0EA5A4] text-white' : 'bg-black/40 text-white'
                  }`}
                  aria-label="Add text overlay"
                >
                  <Type className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleDiscardPreview}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-rose-300 backdrop-blur-md"
                  aria-label="Discard"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Uncut Media Canvas + Optional Aa Text Overlay */}
            <div className="relative z-10 flex flex-1 items-center justify-center overflow-hidden">
              {mode === 'video' ? (
                <video
                  src={previewUrl}
                  autoPlay
                  loop
                  playsInline
                  muted
                  className={mediaFrameCls}
                />
              ) : (
                <img src={previewUrl} alt="Story preview" className={mediaFrameCls} />
              )}

              {(editingOverlay || textOverlay.trim()) && (
                <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 text-center">
                  {editingOverlay ? (
                    <input
                      type="text"
                      maxLength={80}
                      autoFocus
                      value={textOverlay}
                      onChange={(e) => setTextOverlay(e.target.value)}
                      onBlur={() => setEditingOverlay(false)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setEditingOverlay(false);
                      }}
                      placeholder="Add text on photo..."
                      className="w-full rounded-2xl bg-black/55 px-4 py-2.5 text-center text-xl font-extrabold text-white outline-none backdrop-blur-md placeholder:text-white/60"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingOverlay(true)}
                      className="rounded-2xl bg-black/45 px-4 py-2 text-xl font-extrabold text-white backdrop-blur-sm"
                    >
                      {textOverlay}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Floating Bottom Bar */}
            <div className="safe-bottom relative z-20 flex items-center gap-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-5 pb-5">
              <input
                type="text"
                maxLength={140}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add a caption..."
                className="min-w-0 flex-1 rounded-full border border-white/25 bg-black/45 px-4 py-2.5 text-xs text-white outline-none backdrop-blur-md placeholder:text-white/65"
              />
              <button
                type="button"
                onClick={() => setAudienceOpen(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-3 py-2.5 text-[11px] font-bold backdrop-blur-md"
              >
                <AudIcon className="h-3.5 w-3.5" />
                {audLabel}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePublish()}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0EA5A4] text-white shadow-lg transition active:scale-95 disabled:opacity-50"
                aria-label="Share story"
              >
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-4.5 w-4.5" />}
              </button>
            </div>
          </div>
        ) : (
          /* CASE C: Live Edge-to-Edge Camera Viewfinder (with clean dark fallback — ZERO dashed drop-zones) */
          <div className="relative flex flex-1 flex-col bg-[#0A0A0C]">
            {!cameraError ? (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`absolute inset-0 h-full w-full object-cover ${
                  facing === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#111827] via-[#0A0A0C] to-[#0E2A2A] px-8 text-center">
                <span className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
                  <Camera className="h-7 w-7 text-teal-300" />
                </span>
                <h3 className="text-lg font-extrabold text-white">Create a Story</h3>
                <p className="mt-1.5 max-w-xs text-xs text-white/65">
                  Camera preview is unavailable here. Pick a photo or video from your gallery, or write a text story.
                </p>
                <div className="mt-6 flex flex-col gap-2.5 w-full max-w-[230px]">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0EA5A4] px-5 py-3 text-sm font-bold text-white shadow-lg active:scale-95"
                  >
                    <ImageIcon className="h-4 w-4" />
                    Open Gallery
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('text')}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-white/15 px-5 py-3 text-sm font-bold text-white backdrop-blur-md active:scale-95"
                  >
                    <Type className="h-4 w-4" />
                    Create Text Story
                  </button>
                </div>
              </div>
            )}

            {/* Top Floating Controls */}
            <div className="safe-top relative z-20 flex items-center justify-between px-4 pt-3 pb-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/40 backdrop-blur-md"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>

              {recording && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                  0:{String(recordSec).padStart(2, '0')} / 0:30
                </span>
              )}

              {!cameraError && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleTorch()}
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md ${
                      torchOn ? 'bg-amber-400 text-slate-900' : 'bg-black/40 text-white'
                    }`}
                    aria-label="Flash"
                  >
                    <Flashlight className="h-4.5 w-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/40 backdrop-blur-md"
                    aria-label="Flip camera"
                  >
                    <RefreshCw className="h-4.5 w-4.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1" />

            {/* Bottom Camera Shutter + Mode Bar */}
            <div className="safe-bottom relative z-20 space-y-4 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-5 pt-6 pb-5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/30 bg-black/45 backdrop-blur-md active:scale-95"
                  aria-label="Open gallery"
                >
                  <ImageIcon className="h-5 w-5" />
                </button>

                {!cameraError ? (
                  <button
                    type="button"
                    onClick={mode === 'video' ? handleToggleVideoRecord : handleCapturePhoto}
                    className={`flex h-20 w-20 items-center justify-center rounded-full border-4 border-white transition active:scale-95 ${
                      recording ? 'bg-rose-500/30' : 'bg-white/15'
                    }`}
                    aria-label={mode === 'video' ? 'Record video' : 'Take photo'}
                  >
                    <span
                      className={`transition-all ${
                        mode === 'video'
                          ? recording
                            ? 'h-7 w-7 rounded-md bg-rose-500'
                            : 'h-14 w-14 rounded-full bg-rose-500'
                          : 'h-15 w-15 rounded-full bg-white'
                      }`}
                    />
                  </button>
                ) : (
                  <div className="w-20" />
                )}

                <button
                  type="button"
                  onClick={() => setMode('text')}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-black/45 text-white backdrop-blur-md active:scale-95"
                  aria-label="Text story"
                >
                  <Type className="h-5 w-5" />
                </button>
              </div>

              <div className="flex items-center justify-center gap-6 text-xs font-extrabold tracking-wide uppercase">
                {(['image', 'video', 'text'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`transition ${
                      mode === m ? 'text-[#2DD4BF] scale-105' : 'text-white/55'
                    }`}
                  >
                    {m === 'image' ? 'Photo' : m === 'video' ? 'Video' : 'Text'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <AudienceModal
        open={audienceOpen}
        onClose={() => setAudienceOpen(false)}
        initialVisibility={visibility}
        initialAllowedUids={allowedUids}
        title="Story Audience"
        onSave={(v, a) => {
          setVisibility(v === 'private' ? 'friends' : v);
          setAllowedUids(a);
        }}
      />
    </>
  );
};
