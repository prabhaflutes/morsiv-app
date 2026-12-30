import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  Globe,
  MoreVertical,
  Send,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';
import { SafeImage } from '../SafeImage';
import type { Story } from '../../types';

interface StoryGroup {
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorInitial: string;
  authorAvatarBg: string;
  authorAvatarInk: string;
  authorAvatar?: string;
  stories: Story[];
}

interface StoryViewerModalProps {
  groups: StoryGroup[];
  initialAuthorId: string;
  onClose: () => void;
}

const QUICK_REACTIONS = ['❤️', '👏', '🔥', '😂'];

function timeAgo(ts: number): string {
  const sec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  return `${hr}h`;
}

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  groups,
  initialAuthorId,
  onClose,
}) => {
  const { state, markStoryViewed, deleteStory, replyToStory, openUserProfile, pushBackHandler } = useApp();
  const me = state.currentUser;

  useEffect(() => {
    return pushBackHandler(onClose);
  }, [pushBackHandler, onClose]);

  const initialGroupIdx = Math.max(
    0,
    groups.findIndex((g) => g.authorId === initialAuthorId)
  );
  const [groupIdx, setGroupIdx] = useState(initialGroupIdx);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [videoDurationMs, setVideoDurationMs] = useState(5000);

  const swipeStartY = useRef<number | null>(null);
  const markedRef = useRef<Set<string>>(new Set());

  const currentGroup = groups[groupIdx];
  const currentStory = currentGroup?.stories[storyIdx];
  const isMine = Boolean(me && currentStory && currentStory.authorId === me.id);

  // Sync story viewer close if group list shrinks (e.g. after delete)
  useEffect(() => {
    if (!currentGroup || !currentStory) {
      onClose();
    }
  }, [currentGroup, currentStory, onClose]);

  // Mark story viewed
  useEffect(() => {
    if (!currentStory || !me) return;
    if (currentStory.authorId === me.id) return;
    if (currentStory.viewedBy.includes(me.id) || markedRef.current.has(currentStory.id)) return;
    markedRef.current.add(currentStory.id);
    void markStoryViewed(currentStory.id);
  }, [currentStory?.id, me, markStoryViewed]);

  const goNext = () => {
    if (!currentGroup) return;
    if (storyIdx < currentGroup.stories.length - 1) {
      setStoryIdx((i) => i + 1);
      setProgress(0);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
      setProgress(0);
    } else if (groupIdx > 0) {
      const prevG = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setStoryIdx(Math.max(0, prevG.stories.length - 1));
      setProgress(0);
    }
  };

  // Segmented timer (5s for photo/text, actual duration for video)
  useEffect(() => {
    if (!currentStory || paused || menuOpen || viewersOpen) return;
    const durMs = currentStory.type === 'video' ? videoDurationMs : 5000;
    const step = 50;
    const id = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (step / durMs) * 100;
        if (next >= 100) {
          window.clearInterval(id);
          window.setTimeout(goNext, 0);
          return 100;
        }
        return next;
      });
    }, step);
    return () => window.clearInterval(id);
  }, [currentStory?.id, paused, menuOpen, viewersOpen, videoDurationMs, groupIdx, storyIdx]);

  // Reset duration when changing story
  useEffect(() => {
    setProgress(0);
    setVideoDurationMs(5000);
  }, [currentStory?.id]);

  const viewers = useMemo(() => {
    if (!currentStory) return [];
    return currentStory.viewedBy
      .filter((uid) => uid !== currentStory.authorId)
      .map((uid) => state.users.find((u) => u.id === uid))
      .filter(Boolean);
  }, [currentStory, state.users]);

  if (!currentGroup || !currentStory) return null;

  const isLightPaper =
    currentStory.type === 'text' && (currentStory.bgStyle?.includes('#F4EFE6') ?? false);
  const AudIcon =
    currentStory.visibility === 'public'
      ? Globe
      : currentStory.visibility === 'specific'
        ? UserCheck
        : Users;

  const handleReplySend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const txt = replyText.trim();
    if (!txt) return;
    setReplyText('');
    setPaused(false);
    await replyToStory(currentStory, txt);
  };

  const handleDelete = async () => {
    setMenuOpen(false);
    await deleteStory(currentStory.id);
    if (currentGroup.stories.length <= 1) {
      onClose();
    } else {
      setStoryIdx(0);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex flex-col bg-black text-white animate-fade-in"
      onTouchStart={(e) => {
        swipeStartY.current = e.touches[0].clientY;
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        setPaused(false);
        if (swipeStartY.current !== null) {
          const dy = e.changedTouches[0].clientY - swipeStartY.current;
          swipeStartY.current = null;
          if (dy > 110) onClose();
        }
      }}
      onMouseDown={() => setPaused(true)}
      onMouseUp={() => setPaused(false)}
    >
      {/* Top Safe Progress + Author Header */}
      <div className="safe-top pointer-events-auto relative z-20 px-3 pt-2 pb-2 bg-gradient-to-b from-black/70 to-transparent">
        {/* Segmented Progress Bars */}
        <div className="mb-2.5 flex gap-1">
          {currentGroup.stories.map((s, idx) => (
            <div key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
              <div
                className="h-full rounded-full bg-white transition-all duration-75"
                style={{
                  width:
                    idx < storyIdx ? '100%' : idx === storyIdx ? `${Math.min(100, progress)}%` : '0%',
                }}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              openUserProfile(currentStory.authorId);
            }}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <Avatar
              initial={currentStory.authorInitial}
              bg={currentStory.authorAvatarBg}
              ink={currentStory.authorAvatarInk}
              photoUrl={currentStory.authorAvatar}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold">{currentStory.authorName}</span>
                <span className="text-[11px] font-medium text-white/70">
                  {timeAgo(currentStory.createdAt)}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] text-white/75 capitalize">
                <AudIcon className="h-2.5 w-2.5" />
                {currentStory.visibility}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1">
            {isMine && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(true);
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15"
                aria-label="Story menu"
              >
                <MoreVertical className="h-4.5 w-4.5" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15"
              aria-label="Close story"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Story Canvas + Left/Right Tap Zones (WhatsApp-style free aspect ratio) */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-neutral-950">
        {currentStory.type !== 'text' && currentStory.mediaUrl && currentStory.type === 'image' && (
          <img
            src={currentStory.mediaUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
          />
        )}

        {currentStory.type === 'text' ? (
          <div
            className="flex h-full w-full items-center justify-center px-8 text-center"
            style={{ background: currentStory.bgStyle || 'linear-gradient(135deg,#0D6E68,#22A699)' }}
          >
            <p
              className={`text-2xl font-extrabold leading-relaxed ${
                isLightPaper ? 'text-[#1F2937]' : 'text-white'
              }`}
            >
              {currentStory.text}
            </p>
          </div>
        ) : currentStory.type === 'video' && currentStory.mediaUrl ? (
          <video
            key={currentStory.id}
            src={currentStory.mediaUrl}
            autoPlay
            playsInline
            muted={false}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (d && Number.isFinite(d)) setVideoDurationMs(Math.min(31000, d * 1000));
            }}
            className={`relative z-10 ${
              currentStory.aspectMode === '1:1'
                ? 'aspect-square w-full object-cover'
                : currentStory.aspectMode === '4:5'
                  ? 'aspect-[4/5] max-h-full w-full object-cover'
                  : currentStory.aspectMode === '16:9'
                    ? 'aspect-video w-full object-cover'
                    : 'max-h-full max-w-full object-contain'
            }`}
          />
        ) : (
          <SafeImage
            src={currentStory.mediaUrl ?? ''}
            alt={currentStory.caption ?? 'Story'}
            className={`relative z-10 ${
              currentStory.aspectMode === '1:1'
                ? 'aspect-square w-full object-cover'
                : currentStory.aspectMode === '4:5'
                  ? 'aspect-[4/5] max-h-full w-full object-cover'
                  : currentStory.aspectMode === '16:9'
                    ? 'aspect-video w-full object-cover'
                    : 'max-h-full max-w-full object-contain'
            }`}
          />
        )}

        {currentStory.type !== 'text' && currentStory.textOverlay && (
          <div className="pointer-events-none absolute inset-x-6 top-1/2 z-20 -translate-y-1/2 text-center">
            <span className="inline-block rounded-2xl bg-black/45 px-4 py-2 text-xl font-extrabold text-white backdrop-blur-xs">
              {currentStory.textOverlay}
            </span>
          </div>
        )}

        {currentStory.caption && (
          <div className="pointer-events-none absolute inset-x-4 bottom-6 z-20 rounded-2xl bg-black/55 px-4 py-2 text-center text-xs font-medium text-white backdrop-blur-md">
            {currentStory.caption}
          </div>
        )}

        {/* Invisible tap zones: left = prev, right = next */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          className="absolute inset-y-0 left-0 w-1/3"
          aria-label="Previous story"
        />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          className="absolute inset-y-0 right-0 w-2/3"
          aria-label="Next story"
        />
      </div>

      {/* Bottom Safe Bar */}
      <div className="safe-bottom relative z-20 bg-gradient-to-t from-black/80 to-transparent px-4 pt-3 pb-4">
        {isMine ? (
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setViewersOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 text-xs font-bold backdrop-blur-md"
            >
              <Eye className="h-4 w-4 text-[#22A699]" />
              Seen by {viewers.length}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleDelete();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/80 px-3.5 py-2 text-xs font-bold"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex justify-center gap-3">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void replyToStory(currentStory, emoji);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-lg backdrop-blur-md transition active:scale-125"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <form
              onSubmit={handleReplySend}
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-2 rounded-full border border-white/25 bg-black/45 px-4 py-2 backdrop-blur-md"
            >
              <input
                type="text"
                value={replyText}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Reply to ${currentStory.authorName.split(' ')[0]}...`}
                className="flex-1 bg-transparent text-xs text-white outline-none placeholder:text-white/60"
              />
              {replyText.trim() && (
                <button
                  type="submit"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#22A699] text-white"
                  aria-label="Send reply"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              )}
            </form>
          </div>
        )}
      </div>

      {/* Own Story ⋮ Delete Menu */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen(false);
          }}
        >
          <div
            className="safe-bottom w-full max-w-md space-y-2 rounded-t-3xl bg-white p-4 text-[#1F2937] shadow-2xl dark:bg-slate-900 dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="flex w-full items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
            >
              <Trash2 className="h-4.5 w-4.5" />
              Delete Story
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="w-full py-2 text-center text-xs font-bold text-slate-500"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Viewers Drawer */}
      {viewersOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55"
          onClick={(e) => {
            e.stopPropagation();
            setViewersOpen(false);
          }}
        >
          <div
            className="safe-bottom max-h-[55vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 text-[#1F2937] shadow-2xl dark:bg-slate-900 dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Seen by {viewers.length}</h3>
              <button
                type="button"
                onClick={() => setViewersOpen(false)}
                className="rounded-full p-1 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {viewers.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No viewers yet.</p>
            ) : (
              <div className="space-y-2">
                {viewers.map((u) =>
                  u ? (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setViewersOpen(false);
                        onClose();
                        openUserProfile(u.id);
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-3 py-2 text-left dark:bg-slate-800"
                    >
                      <Avatar
                        initial={u.initial}
                        bg={u.avatarBg}
                        ink={u.avatarInk}
                        photoUrl={u.photoUrl}
                        size="sm"
                      />
                      <div>
                        <p className="text-xs font-bold">{u.name}</p>
                        <p className="text-[11px] text-[#0D6E68] dark:text-[#22A699]">
                          @{u.username}
                        </p>
                      </div>
                    </button>
                  ) : null
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
