import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  Film,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  BookOpen,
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

const ASPECT_MODES: Array<{ id: AspectMode; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '16:9', label: '16:9' },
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

const AUDIENCE_META: Record<
  Visibility,
  { label: string; icon: React.FC<{ className?: string }> }
> = {
  public: { label: 'Public (Everyone)', icon: Globe },
  friends: { label: 'Friends Only', icon: Users },
  specific: { label: 'Specific People', icon: UserCheck },
  private: { label: 'Only Me', icon: Lock },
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

  const [step, setStep] = useState<1 | 2>(1);
  const [mode, setMode] = useState<'post' | 'reel' | 'text'>('post');
  const [aspectMode, setAspectMode] = useState<AspectMode>('original');
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [videoThumbDataUrl, setVideoThumbDataUrl] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);

  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [visibility, setVisibility] = useState<Visibility>(isPrivateAccount ? 'friends' : 'public');
  const [allowedUids, setAllowedUids] = useState<string[]>([]);
  const [taggedUsers, setTaggedUsers] = useState<TaggedUser[]>([]);

  const [audienceOpen, setAudienceOpen] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const galleryRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setStep(1);
      setVisibility(isPrivateAccount ? 'friends' : 'public');
      setAspectMode('original');
      setAllowedUids([]);
      setTaggedUsers([]);
      setUploadProgress(0);
    } else {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      setPickedFile(null);
      setVideoThumbDataUrl('');
      setCaption('');
      setLocation('');
      setBookTitle('');
    }
  }, [open, isPrivateAccount]);

  if (!open) return null;

  const isReel = mode === 'reel';
  const isText = mode === 'text';

  const switchMode = (next: 'post' | 'reel' | 'text') => {
    setMode(next);
    setAspectMode('original');
    if (next === 'text') {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      setPickedFile(null);
      setVideoThumbDataUrl('');
    } else if (next === 'reel' && pickedFile && !pickedFile.type.startsWith('video/')) {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      setPickedFile(null);
      setVideoThumbDataUrl('');
    } else if (next === 'post' && pickedFile && pickedFile.type.startsWith('video/')) {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      setPickedFile(null);
      setVideoThumbDataUrl('');
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    const localUrl = URL.createObjectURL(file);
    setPickedFile(file);
    setPreviewUrl(localUrl);
    if (file.type.startsWith('video/')) {
      setMode('reel');
      const { dataUrl } = await extractVideoThumbnail(file);
      setVideoThumbDataUrl(dataUrl);
    } else {
      setMode('post');
      setVideoThumbDataUrl('');
    }
  };

  const canProceed = isText || Boolean(pickedFile);

  const handleSubmit = async () => {
    if (!caption.trim()) {
      showToast('Please write a caption.', 'slate');
      return;
    }
    if (!isText && !pickedFile) {
      setStep(1);
      return;
    }

    setBusy(true);
    setUploadProgress(0);
    try {
      let imageUrl = '';
      let videoUrl: string | undefined;
      let aspectRatio: number | undefined;

      if (!isText && pickedFile) {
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
        mediaType: isReel ? 'reel' : 'post',
        imageUrl,
        ...(videoUrl ? { videoUrl } : {}),
        ...(isText ? { isTextOnly: true } : {}),
        ...(aspectRatio ? { aspectRatio } : {}),
        aspectMode,
        visibility,
        allowedUids: visibility === 'specific' ? allowedUids : [],
        taggedUsers,
        location: location.trim(),
        suggestedBookTitle: bookTitle.trim(),
      });

      onClose();
    } catch (err) {
      showToast(formatFirebaseError(err), 'slate');
    } finally {
      setBusy(false);
    }
  };

  const mediaAspectCls =
    aspectMode === '1:1'
      ? 'aspect-square w-full object-cover'
      : aspectMode === '4:5'
        ? 'aspect-[4/5] max-h-full w-full object-cover'
        : aspectMode === '16:9'
          ? 'aspect-video w-full object-cover'
          : 'max-h-full max-w-full object-contain';

  const aud = AUDIENCE_META[visibility];
  const AudIcon = aud.icon;

  return (
    <>
      <div className="fixed inset-0 z-[70] mx-auto flex max-w-md flex-col bg-white dark:bg-slate-950 animate-fade-in">
        {/* Hidden pickers */}
        <input
          ref={galleryRef}
          type="file"
          accept={isReel ? 'video/*' : 'image/*'}
          onChange={handleFile}
          className="hidden"
        />
        <input
          ref={cameraRef}
          type="file"
          accept={isReel ? 'video/*' : 'image/*'}
          capture="environment"
          onChange={handleFile}
          className="hidden"
        />

        {step === 1 ? (
          /* ================= STEP 1: PICK & PREVIEW ================= */
          <div className="flex flex-1 flex-col bg-[#0A0A0C] text-white">
            {/* Step 1 Header */}
            <header className="safe-top flex items-center justify-between px-4 pt-3 pb-3">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
                aria-label="Close composer"
              >
                <X className="h-5 w-5" />
              </button>
              <h2 className="text-[15px] font-extrabold">
                {isReel ? 'New Reel' : isText ? 'Text Post' : 'New Post'}
              </h2>
              <button
                type="button"
                disabled={!canProceed}
                onClick={() => setStep(2)}
                className="rounded-full bg-[#0EA5A4] px-4 py-1.5 text-xs font-extrabold text-white transition active:scale-95 disabled:opacity-35"
              >
                Next
              </button>
            </header>

            {/* Preview Stage */}
            <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#111216]">
              {isText ? (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0D6E68] via-[#0EA5A4] to-[#0E7490] px-8 text-center">
                  <Type className="mb-3 h-10 w-10 text-white/85" />
                  <p className="text-xl font-extrabold leading-snug text-white">
                    Share a thought with your circle
                  </p>
                  <p className="mt-2 text-xs text-white/75">
                    Write your message on the next screen
                  </p>
                </div>
              ) : previewUrl ? (
                <>
                  {!isReel && (
                    <img
                      src={previewUrl}
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl"
                    />
                  )}
                  <div className="relative z-10 flex h-full w-full items-center justify-center">
                    {isReel || pickedFile?.type.startsWith('video/') ? (
                      <video
                        src={previewUrl}
                        poster={videoThumbDataUrl || undefined}
                        controls
                        muted
                        playsInline
                        className={mediaAspectCls}
                      />
                    ) : (
                      <img src={previewUrl} alt="Selected preview" className={mediaAspectCls} />
                    )}
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center px-8 text-center">
                  <span className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
                    {isReel ? (
                      <Film className="h-7 w-7 text-teal-300" />
                    ) : (
                      <ImageIcon className="h-7 w-7 text-teal-300" />
                    )}
                  </span>
                  <h3 className="text-lg font-extrabold text-white">
                    {isReel ? 'Choose a video for your Reel' : 'Choose a photo'}
                  </h3>
                  <p className="mt-1.5 text-xs text-white/60">
                    Full original framing is preserved by default.
                  </p>
                  <div className="mt-6 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => galleryRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-full bg-[#0EA5A4] px-5 py-2.5 text-xs font-extrabold text-white shadow-lg active:scale-95"
                    >
                      <ImageIcon className="h-4 w-4" />
                      Gallery
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-full bg-white/15 px-5 py-2.5 text-xs font-extrabold text-white backdrop-blur-md active:scale-95"
                    >
                      <Camera className="h-4 w-4" />
                      Camera
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Controls: Change/Aspect pills + Post | Reel | Text Switcher */}
            <div className="safe-bottom space-y-3 bg-[#0A0A0C] px-4 pt-3 pb-4">
              {!isText && previewUrl && (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {ASPECT_MODES.map((am) => (
                      <button
                        key={am.id}
                        type="button"
                        onClick={() => setAspectMode(am.id)}
                        className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                          aspectMode === am.id
                            ? 'bg-white text-slate-900'
                            : 'bg-white/10 text-white/75'
                        }`}
                      >
                        {am.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => galleryRef.current?.click()}
                      className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-teal-300"
                    >
                      Change
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-center gap-6 border-t border-white/10 pt-3 text-xs font-extrabold uppercase tracking-wider">
                {(['post', 'reel', 'text'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchMode(m)}
                    className={`transition ${
                      mode === m ? 'text-[#2DD4BF] scale-105' : 'text-white/50'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* ================= STEP 2: DETAILS & SHARE ================= */
          <div className="flex flex-1 flex-col bg-white text-[#1F2937] dark:bg-slate-950 dark:text-white">
            {/* Step 2 Header with slim integrated progress bar */}
            <header className="safe-top relative flex items-center justify-between border-b border-slate-100 px-3 pt-3 pb-3 dark:border-slate-800">
              <button
                type="button"
                disabled={busy}
                onClick={() => setStep(1)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F4F5F7] dark:hover:bg-slate-800"
                aria-label="Back to preview"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h2 className="text-[15px] font-extrabold">
                {isReel ? 'New Reel' : isText ? 'New Text Post' : 'New Post'}
              </h2>
              <div className="w-9" />

              {busy && !isText && (
                <div className="absolute inset-x-0 bottom-0 h-[3px] bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full bg-[#0EA5A4] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}
            </header>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              {/* Compact rounded thumbnail + borderless caption composer */}
              <div className="flex items-start gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                {!isText && (
                  <div className="relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                    {isReel && videoThumbDataUrl ? (
                      <img src={videoThumbDataUrl} alt="Reel cover" className="h-full w-full object-cover" />
                    ) : isReel ? (
                      <div className="flex h-full w-full items-center justify-center bg-slate-900 text-teal-300">
                        <Film className="h-6 w-6" />
                      </div>
                    ) : (
                      <img src={previewUrl} alt="Thumbnail" className="h-full w-full object-cover" />
                    )}
                    {isReel && (
                      <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 py-0.5 text-[8px] font-bold text-white">
                        REEL
                      </span>
                    )}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <MentionInput
                    multiline
                    rows={isText ? 5 : 3}
                    value={caption}
                    onChange={setCaption}
                    placeholder={
                      isText
                        ? "What's on your mind? Type @ to mention..."
                        : 'Write a caption... type @ to mention or # for hashtags'
                    }
                    className="w-full resize-none bg-transparent text-sm leading-relaxed text-[#1F2937] outline-none placeholder:text-slate-400 dark:text-white"
                  />
                </div>
              </div>

              {/* Hairline-separated details rows */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                <button
                  type="button"
                  onClick={() => setTagOpen(true)}
                  className="flex w-full items-center justify-between py-3.5 text-left"
                >
                  <span className="inline-flex items-center gap-3 text-[13.5px] font-semibold">
                    <Tag className="h-4.5 w-4.5 text-[#0EA5A4]" />
                    Tag People
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                    {taggedUsers.length > 0 ? `${taggedUsers.length} tagged` : ''}
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setAudienceOpen(true)}
                  className="flex w-full items-center justify-between py-3.5 text-left"
                >
                  <span className="inline-flex items-center gap-3 text-[13.5px] font-semibold">
                    <AudIcon className="h-4.5 w-4.5 text-[#0EA5A4]" />
                    Audience
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0EA5A4]">
                    {aud.label}
                    {visibility === 'specific' && allowedUids.length > 0 && ` (${allowedUids.length})`}
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>

                <div className="flex items-center gap-3 py-3">
                  <MapPin className="h-4.5 w-4.5 shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Add location (optional)"
                    className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-slate-400"
                  />
                </div>

                <div className="flex items-center gap-3 py-3">
                  <BookOpen className="h-4.5 w-4.5 shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={bookTitle}
                    onChange={(e) => setBookTitle(e.target.value)}
                    maxLength={20}
                    placeholder="Library book spine title (optional)"
                    className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>

            {/* Bottom Share Button */}
            <div className="safe-bottom border-t border-slate-100 bg-white px-4 pt-3 pb-4 dark:border-slate-800 dark:bg-slate-950">
              <button
                type="button"
                disabled={busy || !caption.trim()}
                onClick={() => void handleSubmit()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3.5 text-sm font-extrabold text-white shadow-md transition active:scale-[0.98] disabled:opacity-45"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy && !isText
                  ? `Uploading ${uploadProgress}%...`
                  : isReel
                    ? 'Share Reel'
                    : 'Share Post'}
              </button>
            </div>
          </div>
        )}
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
