import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Film,
  Globe,
  ImagePlus,
  Loader2,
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

const STORY_ASPECTS: Array<{ id: AspectMode; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '16:9', label: '16:9' },
];

interface CreateStoryModalProps {
  open: boolean;
  onClose: () => void;
}

const TEXT_BG_PRESETS = [
  { id: 'spruce', label: 'Spruce', style: 'linear-gradient(135deg, #0D6E68 0%, #22A699 100%)' },
  { id: 'terracotta', label: 'Terracotta', style: 'linear-gradient(135deg, #C86D51 0%, #E09F7D 100%)' },
  { id: 'cream', label: 'Warm Paper', style: 'linear-gradient(135deg, #F4EFE6 0%, #E5DBC8 100%)' },
  { id: 'twilight', label: 'Slate Dusk', style: 'linear-gradient(135deg, #2C3E50 0%, #4A6572 100%)' },
  { id: 'gold', label: 'Sunlit Amber', style: 'linear-gradient(135deg, #D99B26 0%, #EAB308 100%)' },
];

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({ open, onClose }) => {
  const { state, createStory, showToast } = useApp();
  const isPrivateAccount = Boolean(
    state.currentUser?.isPrivateProfile ?? state.currentUser?.settings?.privacy?.isPrivateProfile
  );

  const [mode, setMode] = useState<'image' | 'video' | 'text'>('image');
  const [aspectMode, setAspectMode] = useState<AspectMode>('original');
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [storyText, setStoryText] = useState('');
  const [bgPreset, setBgPreset] = useState(TEXT_BG_PRESETS[0]);
  const [visibility, setVisibility] = useState<Visibility>(isPrivateAccount ? 'friends' : 'public');
  const [allowedUids, setAllowedUids] = useState<string[]>([]);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setVisibility(isPrivateAccount ? 'friends' : 'public');
      setAspectMode('original');
      setAllowedUids([]);
      setError(null);
      setProgress(0);
    } else {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      setPickedFile(null);
      setCaption('');
      setStoryText('');
    }
  }, [open, isPrivateAccount]);

  if (!open) return null;

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    if (mode === 'video' && file.type.startsWith('video/')) {
      const checkVideo = document.createElement('video');
      checkVideo.preload = 'metadata';
      const checkUrl = URL.createObjectURL(file);
      checkVideo.src = checkUrl;
      checkVideo.onloadedmetadata = () => {
        URL.revokeObjectURL(checkUrl);
        if (checkVideo.duration > 31) {
          setError('Video stories must be 30 seconds or shorter.');
          return;
        }
        if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
        setPickedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
      };
      checkVideo.onerror = () => {
        URL.revokeObjectURL(checkUrl);
        setPickedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
      };
      return;
    }

    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPickedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'text' && !storyText.trim()) {
      setError('Write something for your text story.');
      return;
    }
    if (mode !== 'text' && !pickedFile) {
      setError(mode === 'video' ? 'Pick a video (up to 30s).' : 'Pick a photo from your gallery.');
      return;
    }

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
        bgStyle: mode === 'text' ? bgPreset.style : undefined,
        caption: mode !== 'text' ? caption.trim() : undefined,
        visibility: visibility === 'private' ? 'friends' : visibility,
        allowedUids: visibility === 'specific' ? allowedUids : [],
      });
      onClose();
    } catch (err) {
      const msg = formatFirebaseError(err);
      setError(msg);
      showToast(msg, 'slate');
    } finally {
      setBusy(false);
    }
  };

  const isLightPaper = bgPreset.id === 'cream';
  const AudIcon = visibility === 'public' ? Globe : visibility === 'specific' ? UserCheck : Users;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
        onClick={onClose}
      >
        <form
          onSubmit={handlePublish}
          className="safe-bottom max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#1F2937] dark:text-white">
              Create 24h Story
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-full bg-[#F4F5F7] p-1 text-xs font-bold dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('image');
                setPickedFile(null);
                setPreviewUrl('');
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-full py-2 ${
                mode === 'image' ? 'bg-white text-[#0D6E68] shadow-2xs dark:bg-slate-900 dark:text-[#22A699]' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Photo
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('video');
                setPickedFile(null);
                setPreviewUrl('');
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-full py-2 ${
                mode === 'video' ? 'bg-white text-[#0D6E68] shadow-2xs dark:bg-slate-900 dark:text-[#22A699]' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              Video
            </button>
            <button
              type="button"
              onClick={() => setMode('text')}
              className={`inline-flex items-center justify-center gap-1 rounded-full py-2 ${
                mode === 'text' ? 'bg-white text-[#0D6E68] shadow-2xs dark:bg-slate-900 dark:text-[#22A699]' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              Text
            </button>
          </div>

          {mode === 'text' ? (
            <div className="space-y-2.5">
              <div
                className="flex h-56 items-center justify-center rounded-3xl p-6 text-center shadow-inner"
                style={{ background: bgPreset.style }}
              >
                <textarea
                  rows={4}
                  maxLength={220}
                  value={storyText}
                  onChange={(e) => setStoryText(e.target.value)}
                  placeholder="Share a thought..."
                  className={`w-full resize-none bg-transparent text-center text-xl font-extrabold outline-none placeholder:opacity-60 ${
                    isLightPaper ? 'text-[#1F2937] placeholder:text-slate-500' : 'text-white placeholder:text-white/70'
                  }`}
                />
              </div>
              <div className="flex justify-center gap-2">
                {TEXT_BG_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setBgPreset(preset)}
                    className={`h-8 w-8 rounded-full border-2 transition ${
                      bgPreset.id === preset.id ? 'scale-110 border-[#0D6E68] dark:border-[#22A699]' : 'border-white shadow-xs'
                    }`}
                    style={{ background: preset.style }}
                    aria-label={preset.label}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex max-h-64 min-h-[13rem] w-full flex-col items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed border-slate-200 bg-neutral-950/90 text-slate-500 hover:border-[#0D6E68] dark:border-slate-700 dark:bg-black"
              >
                {previewUrl ? (
                  mode === 'video' ? (
                    <video
                      src={previewUrl}
                      controls
                      muted
                      playsInline
                      className={`max-h-64 w-full bg-black ${
                        aspectMode === '1:1'
                          ? 'aspect-square object-cover'
                          : aspectMode === '4:5'
                            ? 'aspect-[4/5] object-cover'
                            : aspectMode === '16:9'
                              ? 'aspect-video object-cover'
                              : 'object-contain'
                      }`}
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt="Story preview"
                      className={`max-h-64 w-full ${
                        aspectMode === '1:1'
                          ? 'aspect-square object-cover'
                          : aspectMode === '4:5'
                            ? 'aspect-[4/5] object-cover'
                            : aspectMode === '16:9'
                              ? 'aspect-video object-cover'
                              : 'object-contain'
                      }`}
                    />
                  )
                ) : (
                  <>
                    {mode === 'video' ? (
                      <Film className="mb-2 h-8 w-8 text-[#0D6E68] dark:text-[#22A699]" />
                    ) : (
                      <ImagePlus className="mb-2 h-8 w-8 text-[#0D6E68] dark:text-[#22A699]" />
                    )}
                    <span className="text-xs font-bold text-[#1F2937] dark:text-white">
                      {mode === 'video'
                        ? 'Pick Video from Gallery / Camera (max 30s)'
                        : 'Pick Photo from Gallery / Camera'}
                    </span>
                  </>
                )}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept={mode === 'video' ? 'video/*' : 'image/*'}
                onChange={handlePickFile}
                className="hidden"
              />
              {previewUrl && (
                <div className="flex items-center gap-1.5">
                  {STORY_ASPECTS.map((am) => (
                    <button
                      key={am.id}
                      type="button"
                      onClick={() => setAspectMode(am.id)}
                      className={`flex-1 rounded-full py-1.5 text-[11px] font-bold transition ${
                        aspectMode === am.id
                          ? 'bg-[#0D6E68] text-white dark:bg-[#22A699]'
                          : 'bg-[#F4F5F7] text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {am.label}
                    </button>
                  ))}
                </div>
              )}
              <input
                type="text"
                maxLength={140}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Optional caption..."
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-xs outline-none focus:border-[#0D6E68] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          )}

          {busy && mode !== 'text' && (
            <div>
              <div className="mb-1 flex justify-between text-[10.5px] font-bold text-[#0D6E68] dark:text-[#22A699]">
                <span>Uploading story...</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-[#0D6E68] transition-all duration-150 dark:bg-[#22A699]"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {/* Audience selector */}
          <button
            type="button"
            onClick={() => setAudienceOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl border border-[#0D6E68]/30 bg-[#E6F6F6]/70 px-3.5 py-2.5 text-xs font-bold text-[#0D6E68] dark:bg-teal-950/50 dark:text-[#22A699]"
          >
            <span className="inline-flex items-center gap-2">
              <AudIcon className="h-4 w-4" />
              Audience:{' '}
              {visibility === 'public'
                ? 'Public'
                : visibility === 'specific'
                  ? `Specific People (${allowedUids.length})`
                  : 'Friends / Private'}
            </span>
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0D6E68] py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 dark:bg-[#22A699]"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Share to Story
          </button>
        </form>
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
