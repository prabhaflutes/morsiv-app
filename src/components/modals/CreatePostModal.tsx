import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Film,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Tag,
  Type,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatFirebaseError } from '../../utils/firebaseErrors';
import {
  extractVideoThumbnail,
  uploadMediaFile,
} from '../../services/mediaUploadService';
import { MentionInput } from '../MentionInput';
import { AudienceModal } from './AudienceModal';
import { TagPeopleModal } from './TagPeopleModal';
import type { AspectMode, MediaType, TaggedUser, Visibility } from '../../types';

const ASPECT_MODES: Array<{ id: AspectMode; label: string; cls: string }> = [
  { id: 'original', label: 'Original', cls: '' },
  { id: '1:1', label: '1:1', cls: 'aspect-square' },
  { id: '4:5', label: '4:5', cls: 'aspect-[4/5]' },
  { id: '16:9', label: '16:9', cls: 'aspect-video' },
];

interface CreatePostModalProps {
  open: boolean;
  onClose: () => void;
  onPublish: (opts: {
    caption: string;
    mediaType: MediaType;
    imageUrl: string;
    videoUrl?: string;
    isTextOnly?: boolean;
    aspectRatio?: number;
    aspectMode?: AspectMode;
    visibility: Visibility;
    allowedUids?: string[];
    taggedUsers?: TaggedUser[];
    location?: string;
    suggestedBookTitle?: string;
  }) => Promise<void>;
}

const AUDIENCE_BADGE: Record<
  Visibility,
  { label: string; icon: React.FC<{ className?: string }>; cls: string }
> = {
  public: {
    label: 'Public (Everyone)',
    icon: Globe,
    cls: 'border-[#0EA5A4]/40 bg-[#E6F6F6] text-[#0B8786] dark:bg-teal-950/60 dark:text-teal-300',
  },
  friends: {
    label: 'Private / Friends Only',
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
  const { state, showToast } = useApp();
  const isPrivateAccount = Boolean(
    state.currentUser?.isPrivateProfile ?? state.currentUser?.settings?.privacy?.isPrivateProfile
  );

  const [mediaType, setMediaType] = useState<MediaType>('post');
  const [textOnly, setTextOnly] = useState(false);
  const [aspectMode, setAspectMode] = useState<AspectMode>('original');
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [videoThumbDataUrl, setVideoThumbDataUrl] = useState<string>('');
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [visibility, setVisibility] = useState<Visibility>(isPrivateAccount ? 'friends' : 'public');
  const [allowedUids, setAllowedUids] = useState<string[]>([]);
  const [taggedUsers, setTaggedUsers] = useState<TaggedUser[]>([]);

  const [audienceOpen, setAudienceOpen] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Smart default audience whenever modal opens
  useEffect(() => {
    if (open) {
      setVisibility(isPrivateAccount ? 'friends' : 'public');
      setAspectMode('original');
      setAllowedUids([]);
      setTaggedUsers([]);
      setError(null);
      setUploadProgress(0);
    } else {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      setPickedFile(null);
      setVideoThumbDataUrl('');
    }
  }, [open, isPrivateAccount]);

  if (!open) return null;

  const isReel = mediaType === 'reel';

  const handleModeChange = (next: MediaType) => {
    setMediaType(next);
    setTextOnly(false);
    setAspectMode('original');
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setPickedFile(null);
    setVideoThumbDataUrl('');
    setError(null);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    const localUrl = URL.createObjectURL(file);
    setPickedFile(file);
    setPreviewUrl(localUrl);
    setTextOnly(false);

    if (file.type.startsWith('video/')) {
      const { dataUrl } = await extractVideoThumbnail(file);
      setVideoThumbDataUrl(dataUrl);
    } else {
      setVideoThumbDataUrl('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!caption.trim()) {
      setError('Please write a caption.');
      return;
    }

    if (!textOnly && !pickedFile) {
      setError(
        isReel
          ? 'Please pick a video from your gallery or camera.'
          : 'Please pick a photo from your gallery/camera, or switch to Text Only.'
      );
      return;
    }

    setBusy(true);
    setUploadProgress(0);
    try {
      let imageUrl = '';
      let videoUrl: string | undefined;
      let aspectRatio: number | undefined;

      if (!textOnly && pickedFile) {
        const uploaded = await uploadMediaFile(pickedFile, {
          onProgress: setUploadProgress,
          extractedThumbDataUrl: videoThumbDataUrl || undefined,
        });
        imageUrl = uploaded.thumbnailUrl;
        aspectRatio = uploaded.aspectRatio;
        if (uploaded.resourceType === 'video') {
          videoUrl = uploaded.secureUrl;
        }
      }

      await onPublish({
        caption: caption.trim(),
        mediaType,
        imageUrl,
        ...(videoUrl ? { videoUrl } : {}),
        ...(textOnly ? { isTextOnly: true } : {}),
        ...(aspectRatio ? { aspectRatio } : {}),
        aspectMode,
        visibility,
        allowedUids: visibility === 'specific' ? allowedUids : [],
        taggedUsers,
        location: location.trim(),
        suggestedBookTitle: bookTitle.trim(),
      });

      setCaption('');
      setLocation('');
      setBookTitle('');
      setPickedFile(null);
      setPreviewUrl('');
      setVideoThumbDataUrl('');
      setTaggedUsers([]);
      setAllowedUids([]);
      setUploadProgress(0);
      onClose();
    } catch (err) {
      const msg = formatFirebaseError(err);
      setError(msg);
      showToast(msg, 'slate');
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
          className="safe-bottom max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#1F2937] dark:text-white">
              Create {isReel ? 'Reel' : mediaType === 'story' ? 'Story' : 'Post'}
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

          {/* Media Type Selector: Post | Reel | Story */}
          <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-full bg-[#F4F5F7] p-1 text-xs font-bold dark:bg-slate-800">
            {(['post', 'reel', 'story'] as MediaType[]).map((mt) => (
              <button
                key={mt}
                type="button"
                onClick={() => handleModeChange(mt)}
                className={`rounded-full py-2 capitalize transition ${
                  mediaType === mt
                    ? 'bg-white text-[#0EA5A4] shadow-2xs dark:bg-slate-900'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {mt}
              </button>
            ))}
          </div>

          {/* Instagram-style Gallery / Camera Uploader (ZERO paste-URL inputs!) */}
          {!isReel && (
            <div className="mb-2.5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setTextOnly((v) => !v);
                  if (!textOnly) {
                    setPickedFile(null);
                    setPreviewUrl('');
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  textOnly
                    ? 'bg-[#0EA5A4] text-white'
                    : 'bg-[#F4F5F7] text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Type className="h-3 w-3" />
                {textOnly ? 'Text-Only Post On' : 'Text Only'}
              </button>
            </div>
          )}

          {!textOnly ? (
            <div className="mb-3 space-y-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="relative flex max-h-64 min-h-[12rem] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-200 bg-neutral-950/90 text-slate-500 transition hover:border-[#0EA5A4] dark:border-slate-700 dark:bg-black"
              >
                {previewUrl ? (
                  isReel || pickedFile?.type.startsWith('video/') ? (
                    <video
                      src={previewUrl}
                      poster={videoThumbDataUrl || undefined}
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
                      alt="Preview"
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
                    {isReel ? (
                      <Film className="mb-1.5 h-8 w-8 text-[#0EA5A4]" />
                    ) : (
                      <ImagePlus className="mb-1.5 h-8 w-8 text-[#0EA5A4]" />
                    )}
                    <span className="text-xs font-bold text-[#1F2937] dark:text-white">
                      {isReel
                        ? 'Tap to pick Video from Gallery / Camera'
                        : 'Tap to pick Photo from Gallery / Camera'}
                    </span>
                    <span className="mt-1 text-[10.5px] text-slate-400">
                      {isReel
                        ? 'Auto-generates cover thumbnail • Cloudinary upload'
                        : 'Auto-compressed • Direct Cloudinary upload'}
                    </span>
                  </>
                )}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept={isReel ? 'video/*' : 'image/*'}
                onChange={handleFile}
                className="hidden"
              />
              {previewUrl && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {pickedFile?.name}
                      {videoThumbDataUrl ? ' • Cover frame captured' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="font-bold text-[#0EA5A4]"
                    >
                      Change
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {ASPECT_MODES.map((am) => (
                      <button
                        key={am.id}
                        type="button"
                        onClick={() => setAspectMode(am.id)}
                        className={`flex-1 rounded-full py-1.5 text-[11px] font-bold transition ${
                          aspectMode === am.id
                            ? 'bg-[#0EA5A4] text-white'
                            : 'bg-[#F4F5F7] text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {am.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mb-3 flex h-28 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0EA5A4] to-[#0E7490] px-5 text-center text-sm font-bold text-white shadow-inner">
              {caption.trim() || 'Your text post preview appears here...'}
            </div>
          )}

          {/* Upload Progress Bar */}
          {busy && !textOnly && (
            <div className="mb-3">
              <div className="mb-1 flex justify-between text-[10.5px] font-bold text-[#0EA5A4]">
                <span>Uploading {isReel ? 'Reel' : 'Media'}...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-[#0EA5A4] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            {/* Caption with live @mentions autocomplete */}
            <MentionInput
              multiline
              rows={2}
              required
              value={caption}
              onChange={setCaption}
              placeholder="Write a caption... type @ to mention or # for hashtags"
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

            {/* Tag People / Add to Post */}
            <button
              type="button"
              onClick={() => setTagOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-xs font-bold text-[#1F2937] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <Tag className="h-4 w-4 text-[#0EA5A4]" />
                Tag People
                {taggedUsers.length > 0 && ` (${taggedUsers.length})`}
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </button>

            {/* Smart Default Audience Selector */}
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
            Publish {isReel ? 'Reel' : mediaType === 'story' ? 'Story' : 'Post'}
          </button>
        </form>
      </div>

      <TagPeopleModal
        open={tagOpen}
        onClose={() => setTagOpen(false)}
        initialTagged={taggedUsers}
        onSave={setTaggedUsers}
      />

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
