import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Globe, ImagePlus, Link2, Loader2, Lock, UserCheck, Users, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatFirebaseError } from '../../utils/firebaseErrors';
import { compressImageFile, estimateDataUrlKB } from '../../utils/imageCompress';
import { AudienceModal } from './AudienceModal';
import type { MediaType, Visibility } from '../../types';

interface CreatePostModalProps {
  open: boolean;
  onClose: () => void;
  onPublish: (opts: {
    caption: string;
    mediaType: MediaType;
    imageUrl: string;
    videoUrl?: string;
    visibility: Visibility;
    allowedUids?: string[];
    location?: string;
    suggestedBookTitle?: string;
  }) => Promise<void>;
}

const AUDIENCE_BADGE: Record<Visibility, { label: string; icon: React.FC<{ className?: string }>; cls: string }> = {
  public: {
    label: 'Public (Everyone)',
    icon: Globe,
    cls: 'border-[#0EA5A4]/40 bg-[#E6F6F6] text-[#0B8786] dark:bg-teal-950/60 dark:text-teal-300',
  },
  friends: {
    label: 'Friends Only',
    icon: Users,
    cls: 'border-sky-300 bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  },
  specific: {
    label: 'Specific People',
    icon: UserCheck,
    cls: 'border-violet-300 bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  },
  private: {
    label: 'Only Me',
    icon: Lock,
    cls: 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
};

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  open,
  onClose,
  onPublish,
}) => {
  const { settings } = useApp();
  const [sourceMode, setSourceMode] = useState<'gallery' | 'url'>('gallery');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('post');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [allowedUids, setAllowedUids] = useState<string[]>([]);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setVisibility(settings.privacy.defaultPostVisibility || 'public');
      setAllowedUids([]);
      setError(null);
    }
  }, [open, settings.privacy.defaultPostVisibility]);

  if (!open) return null;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 1080,
        maxBytes: 250 * 1024,
      });
      setImageUrl(compressed);
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrl.trim()) {
      setError('Please pick a photo from your gallery or paste an image URL.');
      return;
    }
    if (!caption.trim()) {
      setError('Please write a short caption.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onPublish({
        caption: caption.trim(),
        mediaType,
        imageUrl: imageUrl.trim(),
        ...(videoUrl.trim() ? { videoUrl: videoUrl.trim() } : {}),
        visibility,
        allowedUids: visibility === 'specific' ? allowedUids : [],
        location: location.trim(),
        suggestedBookTitle: bookTitle.trim(),
      });
      setImageUrl('');
      setVideoUrl('');
      setCaption('');
      setLocation('');
      setBookTitle('');
      setAllowedUids([]);
      onClose();
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const aud = AUDIENCE_BADGE[visibility];
  const AudIcon = aud.icon;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
        onClick={onClose}
      >
        <form
          onSubmit={handleSubmit}
          className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up dark:bg-slate-900 safe-bottom"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#1F2937] dark:text-white">
              New Feed Post / Reel
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close post modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {error && (
            <div className="mb-3 rounded-2xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Source toggle */}
          <div className="mb-3 grid grid-cols-2 gap-1 rounded-full bg-[#F4F5F7] p-1 text-xs font-bold dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setSourceMode('gallery')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 transition ${
                sourceMode === 'gallery'
                  ? 'bg-white text-[#0EA5A4] shadow-xs dark:bg-slate-900'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Device Gallery
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('url')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 transition ${
                sourceMode === 'url'
                  ? 'bg-white text-[#0EA5A4] shadow-xs dark:bg-slate-900'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              Image / Video URL
            </button>
          </div>

          {sourceMode === 'gallery' ? (
            <div className="mb-3">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex h-44 w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-200 bg-[#FBF8F3] text-slate-500 transition hover:border-[#0EA5A4] dark:border-slate-700 dark:bg-slate-800"
              >
                {imageUrl.startsWith('data:') ? (
                  <img src={imageUrl} alt="Preview" className="h-full w-full object-cover" />
                ) : (
                  <>
                    <ImagePlus className="mb-1.5 h-7 w-7 text-[#0EA5A4]" />
                    <span className="text-xs font-bold text-[#1F2937] dark:text-white">
                      Tap to pick photo
                    </span>
                    <span className="mt-0.5 text-[10.5px] text-slate-400">
                      Auto-compressed ≤ 250 KB
                    </span>
                  </>
                )}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleFile}
                className="hidden"
              />
              {imageUrl.startsWith('data:') && (
                <p className="mt-1 text-right text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Compressed: {estimateDataUrlKB(imageUrl)} KB
                </p>
              )}
            </div>
          ) : (
            <div className="mb-3 space-y-2">
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Paste image cover URL (https://...)"
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="Optional video URL for Reels (https://...)"
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          )}

          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {(['post', 'reel', 'story'] as MediaType[]).map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setMediaType(mt)}
                  className={`rounded-full py-2 text-xs font-bold capitalize transition ${
                    mediaType === mt
                      ? 'bg-[#0EA5A4] text-white'
                      : 'bg-[#F4F5F7] text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {mt}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              required
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a caption... (add #hashtags to help discovery)"
              className="w-full resize-none rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                maxLength={20}
                placeholder="Book spine title (opt.)"
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3 py-2 text-xs outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Location (opt.)"
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3 py-2 text-xs outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {/* Audience Selector Pill */}
            <button
              type="button"
              onClick={() => setAudienceOpen(true)}
              className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs font-bold transition ${aud.cls}`}
            >
              <span className="inline-flex items-center gap-2">
                <AudIcon className="h-4 w-4" />
                Audience: {aud.label}
                {visibility === 'specific' && allowedUids.length > 0 && ` (${allowedUids.length})`}
              </span>
              <ChevronRight className="h-4 w-4 opacity-70" />
            </button>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Publish {mediaType === 'reel' ? 'Reel' : mediaType === 'story' ? 'Story' : 'Post'}
          </button>
        </form>
      </div>

      <AudienceModal
        open={audienceOpen}
        onClose={() => setAudienceOpen(false)}
        initialVisibility={visibility}
        initialAllowedUids={allowedUids}
        onSave={(nextVis, nextAllowed) => {
          setVisibility(nextVis);
          setAllowedUids(nextAllowed);
        }}
      />
    </>
  );
};
