import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Globe,
  Heart,
  Library,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Send,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { FeedPost, SharedLibraryCard } from '../types';
import { CommentDrawer } from '../components/modals/CommentDrawer';
import { SaveToLibraryModal } from '../components/modals/SaveToLibraryModal';
import { ShareModal } from '../components/modals/ShareModal';

const REACTIONS = ['❤️', '😂', '🔥', '😮', '👏'];

interface FloatingReaction {
  id: string;
  emoji: string;
  left: number;
  drift: number;
}

export const FeedPage: React.FC = () => {
  const {
    state,
    toggleLike,
    takeCoScrollControl,
    toggleCoScrollVoice,
    setCoScrollIndex,
    sendQuickOverlayMessage,
  } = useApp();

  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [savePost, setSavePost] = useState<FeedPost | null>(null);
  const [shareCard, setShareCard] = useState<SharedLibraryCard | null>(null);
  const [quickMsg, setQuickMsg] = useState('');
  const [floating, setFloating] = useState<FloatingReaction[]>([]);
  const [revealedPrivateIds, setRevealedPrivateIds] = useState<Record<string, boolean>>({});
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const posts = state.feedPosts;
  const activeIndex = Math.min(state.coScroll.activeIndex, posts.length - 1);
  const activePost = posts[activeIndex];
  const commentPost = posts.find((p) => p.id === commentPostId) ?? null;

  const participantUsers = state.coScroll.participantIds
    .map((id) => state.users.find((u) => u.id === id))
    .filter(Boolean);

  const triggerReaction = (emoji: string, index: number) => {
    const id = `${Date.now()}-${Math.random()}`;
    const baseLeft = 14 + index * 18;
    const drift = (Math.random() - 0.5) * 44;
    setFloating((prev) => [...prev, { id, emoji, left: baseLeft, drift }]);
    window.setTimeout(() => {
      setFloating((prev) => prev.filter((item) => item.id !== id));
    }, 1950);
  };

  const scrollToPost = (idx: number) => {
    const clamped = Math.max(0, Math.min(posts.length - 1, idx));
    setCoScrollIndex(clamped);
    const el = scrollerRef.current;
    if (el) {
      el.scrollTo({ top: clamped * el.clientHeight, behavior: 'smooth' });
    }
  };

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientHeight === 0) return;
    const nextIdx = Math.round(el.scrollTop / el.clientHeight);
    if (nextIdx !== activeIndex && nextIdx >= 0 && nextIdx < posts.length) {
      setCoScrollIndex(nextIdx);
    }
  };

  const handleQuickSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickMsg.trim()) return;
    sendQuickOverlayMessage(quickMsg);
    setQuickMsg('');
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#CBD5D9]">
      {/* Vertical Snapping Feed */}
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="h-full w-full snap-y snap-mandatory overflow-y-auto no-scrollbar"
      >
        {posts.map((post) => {
          const isLocked =
            state.coScroll.active &&
            post.visibility === 'private' &&
            !revealedPrivateIds[post.id];

          return (
            <section
              key={post.id}
              className="relative h-full w-full snap-start snap-always overflow-hidden bg-slate-800"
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
                    @{post.authorUsername}&apos;s close-friends post is automatically masked so only
                    public posts stream to your Co-Scroll group.
                  </p>
                  <div className="mt-5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scrollToPost(activeIndex + 1)}
                      className="rounded-full bg-[#0EA5A4] px-5 py-2.5 text-xs font-bold text-white shadow-sm"
                    >
                      Skip to Next Public Post
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedPrivateIds((prev) => ({ ...prev, [post.id]: true }))
                      }
                      className="rounded-full bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-sm"
                    >
                      Solo Peek
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <img
                    src={post.imageUrl}
                    alt={post.caption}
                    className="h-full w-full object-cover"
                  />
                  {/* Subtle top & bottom readability scrims */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-slate-900/45 to-transparent" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-slate-900/65 via-slate-900/20 to-transparent" />
                </>
              )}

              {/* Bottom-left caption pill */}
              {!isLocked && (
                <div className="absolute bottom-[198px] left-3.5 max-w-[70%] rounded-2xl bg-[#1F2937]/72 px-3.5 py-2.5 text-white shadow-lg backdrop-blur-md">
                  <div className="flex items-center gap-1.5 text-[13px]">
                    <span className="font-extrabold">@{post.authorUsername}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-white/85">
                      {post.visibility === 'public' ? (
                        <Globe className="h-3 w-3" />
                      ) : (
                        <Lock className="h-3 w-3 text-amber-300" />
                      )}
                      {post.visibility === 'public' ? 'Public' : 'Private'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[13px] leading-snug text-white/95">{post.caption}</p>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Top Floating Sync Bar (exact glassmorphic pill matching reference screen 2) */}
      <div className="pointer-events-none absolute inset-x-0 top-3 z-20 px-3">
        <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-full bg-[#3A434D]/82 px-2.5 py-2 text-white shadow-xl backdrop-blur-md">
          {/* Left: 3 avatars + live status */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex shrink-0 -space-x-2">
              {participantUsers.slice(0, 3).map((u) =>
                u ? (
                  <div
                    key={u.id}
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#3A434D] text-[11px] font-bold"
                    style={{ backgroundColor: u.avatarBg, color: u.avatarInk }}
                  >
                    {u.initial}
                  </div>
                ) : null
              )}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 animate-live-dot" />
                <span className="truncate text-[11px] font-bold text-emerald-300">Live Sync</span>
              </div>
              <p className="truncate text-[11px] font-medium text-white/90">
                {state.coScroll.driverName} scrolling •{' '}
                {activePost?.visibility === 'private' ? 'Private' : 'Public'}
              </p>
            </div>
          </div>

          {/* Right: Take Control + Voice On / Mute */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={takeCoScrollControl}
              className={`rounded-full px-3 py-2 text-[11px] font-extrabold whitespace-nowrap transition active:scale-95 ${
                state.coScroll.driverIsMe
                  ? 'bg-[#0EA5A4] text-white'
                  : 'bg-white text-[#1F2937]'
              }`}
            >
              {state.coScroll.driverIsMe ? 'In Control' : 'Take Control'}
            </button>

            <button
              type="button"
              onClick={toggleCoScrollVoice}
              className={`flex flex-col items-center justify-center rounded-full px-2.5 py-1 text-[9.5px] font-extrabold leading-tight transition active:scale-95 ${
                state.coScroll.voiceOn
                  ? 'bg-[#6EE79D] text-[#0B3B21]'
                  : 'bg-slate-600/90 text-white'
              }`}
              aria-label="Toggle voice"
            >
              {state.coScroll.voiceOn ? (
                <Mic className="h-3.5 w-3.5" />
              ) : (
                <MicOff className="h-3.5 w-3.5" />
              )}
              <span>{state.coScroll.voiceOn ? 'Voice On' : 'Muted'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Quick Messages Overlay */}
      {state.coScroll.liveMessages.length > 0 && (
        <div className="pointer-events-none absolute bottom-[268px] left-3.5 z-20 flex max-w-[68%] flex-col gap-1.5">
          {state.coScroll.liveMessages.map((lm) => (
            <div
              key={lm.id}
              className="inline-flex w-fit items-center gap-1.5 rounded-2xl bg-[#1F2937]/75 px-3 py-1.5 text-xs text-white shadow-md backdrop-blur-md animate-slide-up"
            >
              <span className="font-bold text-[#6EE79D]">{lm.sender}:</span>
              <span>{lm.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Subtle Up/Down step buttons on left edge for desktop mice */}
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

      {/* Right-side Action Stack matching reference screen 2 */}
      {activePost && (
        <div className="absolute right-3 bottom-[198px] z-20 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => toggleLike(activePost.id)}
            className="flex h-[58px] w-[58px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#3A434D]/82 text-white shadow-lg backdrop-blur-md transition active:scale-95"
          >
            <Heart
              className={`h-5 w-5 transition ${
                activePost.likedByMe ? 'fill-rose-500 text-rose-500 scale-110' : ''
              }`}
            />
            <span className="text-[10.5px] font-bold">
              {activePost.likedByMe ? activePost.likes : 'Like'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCommentPostId(activePost.id)}
            className="flex h-[58px] w-[58px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#3A434D]/82 text-white shadow-lg backdrop-blur-md transition active:scale-95"
          >
            <MessageSquare className="h-5 w-5" />
            <span className="text-[10px] font-bold">
              {activePost.comments.length > 0 ? `Note (${activePost.comments.length})` : 'Comment'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSavePost(activePost)}
            className="flex h-[58px] w-[58px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#3A434D]/82 text-white shadow-lg backdrop-blur-md transition active:scale-95"
          >
            <Library className="h-5 w-5" />
            <span className="text-[10px] font-bold">+ Library</span>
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
            className="flex h-[58px] w-[58px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#3A434D]/82 text-white shadow-lg backdrop-blur-md transition active:scale-95"
          >
            <Send className="h-5 w-5" />
            <span className="text-[10.5px] font-bold">Share</span>
          </button>
        </div>
      )}

      {/* Floating Emoji Reactions Layer */}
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

      {/* Bottom Emoji Reaction Row + Quick Message Input */}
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

      {/* Drawers & Modals */}
      <CommentDrawer post={commentPost} onClose={() => setCommentPostId(null)} />
      <SaveToLibraryModal post={savePost} onClose={() => setSavePost(null)} />
      <ShareModal card={shareCard} onClose={() => setShareCard(null)} />
    </div>
  );
};
