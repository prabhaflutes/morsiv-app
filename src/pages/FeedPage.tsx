import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Globe,
  Heart,
  Library,
  Lock,
  MessageSquare,
  MoreVertical,
  Plus,
  RefreshCw,
  Send,
  Tag,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { FeedPost, SharedLibraryCard, Visibility } from '../types';
import { SafeImage } from '../components/SafeImage';
import { Avatar } from '../components/Avatar';
import { MentionText } from '../components/MentionText';
import { CommentDrawer } from '../components/modals/CommentDrawer';
import { CreatePostModal } from '../components/modals/CreatePostModal';
import { EditPostModal } from '../components/modals/EditPostModal';
import { SaveToLibraryModal } from '../components/modals/SaveToLibraryModal';
import { ShareModal } from '../components/modals/ShareModal';
import { SyncTargetSheet } from '../components/modals/SyncTargetSheet';
import { hapticLight } from '../utils/haptics';

const REACTIONS = ['❤️', '😂', '🔥', '😮', '👏'];

interface FloatingReaction {
  id: string;
  emoji: string;
  left: number;
  drift: number;
}

const VIS_META: Record<Visibility, { label: string; icon: React.FC<{ className?: string }>; cls: string }> = {
  public: { label: 'Public', icon: Globe, cls: 'text-teal-200' },
  friends: { label: 'Friends', icon: Users, cls: 'text-sky-200' },
  specific: { label: 'Specific', icon: UserCheck, cls: 'text-violet-200' },
  private: { label: 'Only Me', icon: Lock, cls: 'text-amber-300' },
};

export const FeedPage: React.FC = () => {
  const {
    state,
    settings,
    createFeedPost,
    deleteFeedPost,
    toggleLike,
    setCoScrollIndex,
    sendQuickOverlayMessage,
    openUserProfile,
    triggerRefresh,
  } = useApp();

  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [savePost, setSavePost] = useState<FeedPost | null>(null);
  const [syncPost, setSyncPost] = useState<FeedPost | null>(null);
  const [shareCard, setShareCard] = useState<SharedLibraryCard | null>(null);
  const [menuPost, setMenuPost] = useState<FeedPost | null>(null);
  const [editPost, setEditPost] = useState<FeedPost | null>(null);
  const [taggedSheetPost, setTaggedSheetPost] = useState<FeedPost | null>(null);
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [quickMsg, setQuickMsg] = useState('');
  const [floating, setFloating] = useState<FloatingReaction[]>([]);
  const [revealedPrivateIds, setRevealedPrivateIds] = useState<Record<string, boolean>>({});
  const [heartBurstPostId, setHeartBurstPostId] = useState<string | null>(null);
  const lastTapRef = useRef<number>(0);
  const pullStartRef = useRef<number | null>(null);
  const [pulling, setPulling] = useState(false);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const posts = state.feedPosts;
  const activeIndex = posts.length === 0 ? 0 : Math.min(state.coScroll.activeIndex, posts.length - 1);
  const activePost = posts[activeIndex];
  const commentPost = posts.find((p) => p.id === commentPostId) ?? null;
  const myUid = state.currentUser?.id;

  // Follow live driver scroll index automatically when another user drives
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || state.coScroll.driverIsMe || posts.length === 0) return;
    const targetTop = Math.min(state.coScroll.activeIndex, posts.length - 1) * el.clientHeight;
    if (Math.abs(el.scrollTop - targetTop) > el.clientHeight * 0.4) {
      el.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  }, [state.coScroll.activeIndex, state.coScroll.driverIsMe, posts.length]);

  const triggerReaction = (emoji: string, index: number) => {
    hapticLight();
    const id = `${Date.now()}-${Math.random()}`;
    const baseLeft = 14 + index * 18;
    const drift = (Math.random() - 0.5) * 44;
    setFloating((prev) => [...prev, { id, emoji, left: baseLeft, drift }]);
    window.setTimeout(() => {
      setFloating((prev) => prev.filter((item) => item.id !== id));
    }, 1950);
  };

  const handleMediaTap = (post: FeedPost) => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      hapticLight();
      if (!post.likedByMe) {
        void toggleLike(post.id);
      }
      setHeartBurstPostId(post.id);
      window.setTimeout(() => setHeartBurstPostId(null), 650);
    }
    lastTapRef.current = now;
  };

  const scrollToPost = (idx: number) => {
    const clamped = Math.max(0, Math.min(posts.length - 1, idx));
    void setCoScrollIndex(clamped);
    const el = scrollerRef.current;
    if (el) {
      el.scrollTo({ top: clamped * el.clientHeight, behavior: 'smooth' });
    }
  };

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientHeight === 0 || posts.length === 0) return;
    const nextIdx = Math.round(el.scrollTop / el.clientHeight);
    if (nextIdx !== activeIndex && nextIdx >= 0 && nextIdx < posts.length) {
      void setCoScrollIndex(nextIdx);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const el = scrollerRef.current;
    if (el && el.scrollTop <= 2) {
      pullStartRef.current = e.touches[0].clientY;
    } else {
      pullStartRef.current = null;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (pullStartRef.current === null) return;
    const delta = e.changedTouches[0].clientY - pullStartRef.current;
    pullStartRef.current = null;
    if (delta > 85) {
      setPulling(true);
      hapticLight();
      triggerRefresh();
      window.setTimeout(() => setPulling(false), 600);
    }
  };

  const handleQuickSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickMsg.trim()) return;
    await sendQuickOverlayMessage(quickMsg);
    setQuickMsg('');
  };

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#CBD5D9] dark:bg-slate-950"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Clean Minimal Top Header (NO Co-Scroll/Sync button in header!) */}
      <div className="pointer-events-none safe-top absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pt-2 pb-3 bg-gradient-to-b from-slate-900/50 to-transparent">
        <span className="pointer-events-auto text-lg font-extrabold tracking-tight text-white drop-shadow">
          Feed
        </span>
        <button
          id="btn-create-post"
          type="button"
          onClick={() => setShowCreatePost(true)}
          className="pointer-events-auto inline-flex h-9 items-center gap-1 rounded-full bg-[#0EA5A4] px-3.5 text-xs font-extrabold text-white shadow-md transition active:scale-95"
          aria-label="Create new post or reel"
        >
          <Plus className="h-4 w-4" />
          Post
        </button>
      </div>

      {pulling && (
        <div className="pointer-events-none absolute top-16 left-1/2 z-30 -translate-x-1/2 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-[#0EA5A4] shadow-md">
          Refreshing feed...
        </div>
      )}

      {/* Empty state */}
      {posts.length === 0 ? (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#FBF8F3] via-white to-[#F4F5F7] px-8 text-center dark:from-slate-900 dark:via-slate-950 dark:to-slate-900">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950">
            <Plus className="h-8 w-8" />
          </div>
          <h2 className="mt-5 text-lg font-extrabold text-[#1F2937] dark:text-white">
            Your feed is ready
          </h2>
          <p className="mt-1.5 max-w-[260px] text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Share a photo, reel, or story with Public, Friends, or Specific People — then tap Sync on any post to watch together.
          </p>
          <button
            id="btn-empty-create-post"
            type="button"
            onClick={() => setShowCreatePost(true)}
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#0EA5A4] px-5 py-2.5 text-sm font-bold text-white shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Create First Post
          </button>
        </div>
      ) : (
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="h-full w-full snap-y snap-mandatory overflow-y-auto no-scrollbar"
        >
          {posts.map((post) => {
            const isLocked =
              state.coScroll.active &&
              settings.library.privatePostShield &&
              post.visibility === 'private' &&
              !revealedPrivateIds[post.id];
            const vis = VIS_META[post.visibility] ?? VIS_META.public;
            const VisIcon = vis.icon;

            return (
              <section
                key={post.id}
                onClick={() => !isLocked && handleMediaTap(post)}
                className="relative h-full w-full snap-start snap-always overflow-hidden bg-slate-900"
              >
                {isLocked ? (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#FBF8F3] via-[#EEF3F4] to-[#E3ECEC] px-8 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white text-[#0EA5A4] shadow-md">
                      <Lock className="h-7 w-7" />
                    </div>
                    <h2 className="mt-5 text-lg font-extrabold text-[#1F2937]">
                      Private post hidden during Co-Scroll
                    </h2>
                    <p className="mt-2 max-w-[270px] text-xs leading-relaxed text-slate-600">
                      @{post.authorUsername}&apos;s private post is shielded while syncing with others.
                    </p>
                    <div className="mt-5 flex items-center gap-2">
                      {activeIndex < posts.length - 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            scrollToPost(activeIndex + 1);
                          }}
                          className="rounded-full bg-[#0EA5A4] px-5 py-2.5 text-xs font-bold text-white shadow-sm"
                        >
                          Skip to Next
                        </button>
                      )}
                      {post.authorId === myUid && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRevealedPrivateIds((prev) => ({ ...prev, [post.id]: true }));
                          }}
                          className="rounded-full bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-sm"
                        >
                          Solo Peek
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    {post.isTextOnly ? (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0EA5A4] via-[#0B8786] to-[#0E7490] px-10 text-center">
                        <p className="text-2xl font-extrabold leading-relaxed text-white drop-shadow">
                          <MentionText text={post.caption} mentionClassName="underline text-amber-200 font-extrabold" />
                        </p>
                      </div>
                    ) : (
                      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black/5 dark:bg-black">
                        {/* Subtle blurred ambient fill so 16:9, 1:1, and portrait photos feel seamless */}
                        {post.imageUrl && (
                          <img
                            src={post.imageUrl}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
                          />
                        )}
                        {post.videoUrl && !settings.appearance.dataSaver ? (
                          <video
                            src={post.videoUrl}
                            poster={post.imageUrl}
                            autoPlay
                            loop
                            muted={!state.coScroll.voiceOn}
                            playsInline
                            className={`relative z-10 ${
                              post.aspectMode === '1:1'
                                ? 'aspect-square w-full object-cover'
                                : post.aspectMode === '4:5'
                                  ? 'aspect-[4/5] max-h-[78vh] w-full object-cover'
                                  : post.aspectMode === '16:9'
                                    ? 'aspect-video w-full object-cover'
                                    : 'h-auto max-h-[78vh] w-full object-contain'
                            }`}
                          />
                        ) : (
                          <SafeImage
                            src={post.imageUrl}
                            alt={post.caption}
                            className={`relative z-10 ${
                              post.aspectMode === '1:1'
                                ? 'aspect-square w-full object-cover'
                                : post.aspectMode === '4:5'
                                  ? 'aspect-[4/5] max-h-[78vh] w-full object-cover'
                                  : post.aspectMode === '16:9'
                                    ? 'aspect-video w-full object-cover'
                                    : 'h-auto max-h-[78vh] w-full object-contain'
                            }`}
                            fallbackLabel={post.caption}
                          />
                        )}
                      </div>
                    )}

                    {/* Double-tap heart burst */}
                    {heartBurstPostId === post.id && (
                      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                        <Heart className="h-24 w-24 animate-ping fill-rose-500 text-rose-500 drop-shadow-2xl" />
                      </div>
                    )}

                    <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-slate-900/45 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-slate-900/70 via-slate-900/20 to-transparent" />
                  </>
                )}

                {!isLocked && (
                  <div className="absolute bottom-[198px] left-3.5 max-w-[68%] space-y-1.5">
                    {post.taggedUsers && post.taggedUsers.length > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTaggedSheetPost(post);
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-slate-900/70 px-2.5 py-1 text-[10.5px] font-bold text-white backdrop-blur-md"
                      >
                        <Tag className="h-3 w-3 text-[#0EA5A4]" />
                        {post.taggedUsers.length}{' '}
                        {post.taggedUsers.length === 1 ? 'person' : 'people'} tagged
                      </button>
                    )}

                    <div className="rounded-2xl bg-[#1F2937]/72 px-3.5 py-2.5 text-white shadow-lg backdrop-blur-md">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openUserProfile(post.authorId);
                        }}
                        className="flex items-center gap-2 text-left"
                      >
                        <Avatar
                          initial={post.authorInitial}
                          bg={post.avatarBg}
                          ink={post.avatarInk}
                          photoUrl={post.authorPhotoUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <span className="block truncate text-[13px] font-extrabold leading-tight">
                            @{post.authorUsername}
                          </span>
                          <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ${vis.cls}`}>
                            <VisIcon className="h-2.5 w-2.5" />
                            {vis.label}
                            {post.mediaType === 'reel' && ' • Reel'}
                          </span>
                        </div>
                      </button>
                      {!post.isTextOnly && (
                        <p className="mt-1.5 text-[12.5px] leading-snug text-white/95">
                          <MentionText text={post.caption} mentionClassName="font-bold text-teal-300" />
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Live Quick Messages Overlay */}
      {state.coScroll.liveMessages.length > 0 && (
        <div className="pointer-events-none absolute bottom-[276px] left-3.5 z-20 flex max-w-[66%] flex-col gap-1.5">
          {state.coScroll.liveMessages.map((lm) => (
            <div
              key={lm.id}
              className="inline-flex w-fit items-center gap-1.5 rounded-2xl bg-[#1F2937]/78 px-3 py-1.5 text-xs text-white shadow-md backdrop-blur-md animate-slide-up"
            >
              <span className="font-bold text-[#6EE79D]">{lm.sender}:</span>
              <span>{lm.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Desktop step arrows */}
      {posts.length > 1 && (
        <div className="pointer-events-none absolute top-1/2 left-2.5 z-10 hidden -translate-y-1/2 flex-col gap-1.5 sm:flex">
          <button
            type="button"
            onClick={() => scrollToPost(activeIndex - 1)}
            disabled={activeIndex === 0}
            className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/40 text-white backdrop-blur-md hover:bg-slate-900/65 disabled:opacity-30"
            aria-label="Previous post"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollToPost(activeIndex + 1)}
            disabled={activeIndex === posts.length - 1}
            className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/40 text-white backdrop-blur-md hover:bg-slate-900/65 disabled:opacity-30"
            aria-label="Next post"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Right-side Action Stack (includes dedicated IN-POST / IN-REEL Sync button + ⋮ menu) */}
      {activePost && (
        <div className="absolute right-3 bottom-[198px] z-20 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              hapticLight();
              void toggleLike(activePost.id);
            }}
            className="flex h-[52px] w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#3A434D]/82 text-white shadow-lg backdrop-blur-md transition active:scale-95"
          >
            <Heart
              className={`h-5 w-5 transition ${
                activePost.likedByMe ? 'fill-rose-500 text-rose-500 scale-110' : ''
              }`}
            />
            <span className="text-[10px] font-bold">
              {activePost.likes > 0 ? activePost.likes : 'Like'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCommentPostId(activePost.id)}
            className="flex h-[52px] w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#3A434D]/82 text-white shadow-lg backdrop-blur-md transition active:scale-95"
          >
            <MessageSquare className="h-5 w-5" />
            <span className="text-[10px] font-bold">
              {activePost.comments.length > 0 ? activePost.comments.length : 'Reply'}
            </span>
          </button>

          {/* Dedicated IN-POST / IN-REEL SYNC BUTTON */}
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setSyncPost(activePost);
            }}
            className="flex h-[54px] w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-[#0EA5A4]/70 bg-[#0EA5A4]/90 text-white shadow-lg backdrop-blur-md transition active:scale-95"
            aria-label="Sync and watch together"
          >
            <RefreshCw className="h-4.5 w-4.5" />
            <span className="text-[10px] font-extrabold">Sync</span>
          </button>

          <button
            type="button"
            onClick={() => setSavePost(activePost)}
            className="flex h-[52px] w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#3A434D]/82 text-white shadow-lg backdrop-blur-md transition active:scale-95"
          >
            <Library className="h-5 w-5" />
            <span className="text-[9.5px] font-bold">Save</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setShareCard({
                kind: 'book',
                id: activePost.id,
                title: activePost.suggestedBookTitle,
                subtitle: `${activePost.mediaType.toUpperCase()} by @${activePost.authorUsername}`,
                mediaType: activePost.mediaType,
                thumbnail: activePost.imageUrl,
                ownerLabel: `@${activePost.authorUsername}`,
              })
            }
            className="flex h-[50px] w-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#3A434D]/82 text-white shadow-lg backdrop-blur-md transition active:scale-95"
          >
            <Send className="h-4.5 w-4.5" />
            <span className="text-[9.5px] font-bold">Share</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuPost(activePost)}
            className="flex h-9 w-[56px] items-center justify-center rounded-2xl bg-[#3A434D]/82 text-white shadow-lg backdrop-blur-md"
            aria-label="More post options"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Floating Emoji Reactions */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[132px] z-30 h-72 overflow-hidden">
        {floating.map((item) => (
          <span
            key={item.id}
            className="animate-float-reaction absolute bottom-0 text-3xl drop-shadow-md"
            style={
              {
                left: `${item.left}%`,
                '--drift': `${item.drift}px`,
              } as React.CSSProperties
            }
          >
            {item.emoji}
          </span>
        ))}
      </div>

      {/* Bottom Emoji Row + Quick Message */}
      {posts.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[82px] z-20 space-y-2.5 px-3">
          <div className="pointer-events-auto grid grid-cols-5 gap-2">
            {REACTIONS.map((emoji, i) => (
              <button
                key={emoji}
                type="button"
                onClick={() => triggerReaction(emoji, i)}
                className="flex h-[42px] items-center justify-center rounded-full bg-[#3A434D]/84 text-lg shadow-md backdrop-blur-md transition hover:scale-105 active:scale-90"
                aria-label={`React with ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleQuickSend}
            className="pointer-events-auto flex items-center gap-2 rounded-full bg-white/96 px-4 py-2.5 shadow-lg backdrop-blur-md"
          >
            <input
              type="text"
              value={quickMsg}
              onChange={(e) => setQuickMsg(e.target.value)}
              placeholder="Quick message..."
              className="flex-1 bg-transparent text-[14px] text-[#1F2937] placeholder:text-slate-400 outline-none"
            />
            {quickMsg.trim() && (
              <button
                type="submit"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0EA5A4] text-white"
                aria-label="Send quick message"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            )}
          </form>
        </div>
      )}

      {/* 3-Dot Action Sheet */}
      {menuPost && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs animate-fade-in"
          onClick={() => setMenuPost(null)}
        >
          <div
            className="safe-bottom w-full max-w-md space-y-1.5 rounded-t-3xl bg-white p-4 shadow-2xl animate-slide-up dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                const target = menuPost;
                setMenuPost(null);
                setSyncPost(target);
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-[#E6F6F6] px-4 py-3 text-left text-sm font-bold text-[#0EA5A4] dark:bg-teal-950/60"
            >
              <RefreshCw className="h-4.5 w-4.5" />
              Sync / Watch Together
            </button>

            {menuPost.authorId === myUid && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const target = menuPost;
                    setMenuPost(null);
                    setEditPost(target);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-left text-sm font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
                >
                  <Tag className="h-4.5 w-4.5 text-[#0EA5A4]" />
                  Edit Post / Audience / Tags
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = menuPost.id;
                    setMenuPost(null);
                    void deleteFeedPost(id);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-left text-sm font-bold text-rose-600 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <Trash2 className="h-4.5 w-4.5" />
                  Delete Post
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setMenuPost(null)}
              className="w-full rounded-2xl py-2.5 text-center text-xs font-bold text-slate-500"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Tagged People Bottom Sheet */}
      {taggedSheetPost && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setTaggedSheetPost(null)}
        >
          <div
            className="safe-bottom w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-3 text-sm font-extrabold text-[#1F2937] dark:text-white">
              Tagged in this {taggedSheetPost.mediaType}
            </h3>
            <div className="space-y-2">
              {(taggedSheetPost.taggedUsers ?? []).map((t) => (
                <button
                  key={t.uid}
                  type="button"
                  onClick={() => {
                    setTaggedSheetPost(null);
                    openUserProfile(t.uid);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-3 py-2.5 text-left dark:bg-slate-800"
                >
                  <Avatar
                    initial={t.initial}
                    bg={t.avatarBg}
                    ink={t.avatarInk}
                    photoUrl={t.photoUrl}
                    size="sm"
                  />
                  <div>
                    <p className="text-xs font-bold text-[#1F2937] dark:text-white">{t.name}</p>
                    <p className="text-[11px] text-[#0EA5A4]">@{t.username}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <CreatePostModal
        open={showCreatePost}
        onClose={() => setShowCreatePost(false)}
        onPublish={createFeedPost}
      />
      <EditPostModal post={editPost} onClose={() => setEditPost(null)} />
      <SyncTargetSheet post={syncPost} onClose={() => setSyncPost(null)} />
      <CommentDrawer post={commentPost} onClose={() => setCommentPostId(null)} />
      <SaveToLibraryModal post={savePost} onClose={() => setSavePost(null)} />
      <ShareModal card={shareCard} onClose={() => setShareCard(null)} />
    </div>
  );
};
