import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  Copy,
  Edit3,
  Film,
  Grid3X3,
  MapPin,
  MoreVertical,
  QrCode,
  Settings,
  Shield,
  Trash2,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { SafeImage } from '../components/SafeImage';
import { PullToRefresh } from '../components/PullToRefresh';
import { IdCardModal } from '../components/modals/IdCardModal';
import { AudienceModal } from '../components/modals/AudienceModal';
import { computeAgeFromDob } from '../utils/username';
import type { FeedPost } from '../types';

export const ProfilePage: React.FC = () => {
  const {
    state,
    settings,
    setOverlayView,
    setActiveTab,
    updatePostAudience,
    deleteFeedPost,
    triggerRefresh,
    showToast,
  } = useApp();

  const [copied, setCopied] = useState(false);
  const [showIdCard, setShowIdCard] = useState(false);
  const [tab, setTab] = useState<'posts' | 'reels' | 'rooms'>('posts');
  const [menuPost, setMenuPost] = useState<FeedPost | null>(null);
  const [audiencePost, setAudiencePost] = useState<FeedPost | null>(null);

  const user = state.currentUser;
  if (!user) return null;

  const myPosts = state.feedPosts.filter((p) => p.authorId === user.id);
  const gridPosts = myPosts.filter((p) => p.mediaType !== 'reel');
  const reels = myPosts.filter((p) => p.mediaType === 'reel');
  const friendsCount = state.users.filter((u) => u.isFriend).length;
  const roomsCount = state.libraryRooms.length;
  const age = settings.privacy.showAge ? computeAgeFromDob(user.dob) : null;
  const idLabel = `#${user.numericId}`;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(`@${user.username} • ${idLabel}`);
    } catch {
      // Ignore in restricted WebView
    }
    setCopied(true);
    showToast(`Copied @${user.username} • ${idLabel}`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="safe-top safe-bottom fixed inset-0 z-40 mx-auto flex max-w-md flex-col bg-[#FBF8F3] dark:bg-slate-950">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-200/70 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setOverlayView('none')}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#1F2937] hover:bg-[#F4F5F7] dark:text-white dark:hover:bg-slate-800"
          aria-label="Back"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-[16px] font-extrabold text-[#1F2937] dark:text-white">My Profile</h1>
        <button
          id="btn-open-settings"
          type="button"
          onClick={() => setOverlayView('settings')}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#1F2937] hover:bg-[#F4F5F7] dark:text-white dark:hover:bg-slate-800"
          aria-label="Open Settings"
        >
          <Settings className="h-5 w-5" />
        </button>
      </header>

      {/* Pull-to-refresh body */}
      <PullToRefresh onRefresh={triggerRefresh} className="flex-1 no-scrollbar">
        <div className="px-4 pt-5 pb-4">
          <div className="flex flex-col items-center rounded-3xl border border-slate-200/70 bg-white px-5 py-6 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <Avatar
              initial={user.initial}
              bg={user.avatarBg}
              ink={user.avatarInk}
              photoUrl={user.photoUrl}
              size="lg"
              online={settings.privacy.onlineStatus}
            />

            <h2 className="mt-3.5 text-xl font-extrabold text-[#1F2937] dark:text-white">
              {user.name}
            </h2>
            <p className="mt-0.5 text-sm font-bold text-[#0EA5A4]">@{user.username}</p>

            <button
              type="button"
              onClick={handleCopyId}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#E6F6F6] px-3 py-1 text-xs font-bold text-[#0B8786] transition active:scale-95 dark:bg-teal-950/70 dark:text-teal-300"
            >
              {idLabel}
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            </button>

            {user.bio && (
              <p className="mt-3 max-w-[280px] text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {user.bio}
              </p>
            )}

            {(user.city || age !== null) && (
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3 text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
                {user.city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#0EA5A4]" />
                    {user.city}
                  </span>
                )}
                {age !== null && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-[#0EA5A4]" />
                    {age} yrs
                  </span>
                )}
              </div>
            )}

            {/* Counts */}
            <div className="mt-5 grid w-full grid-cols-3 gap-2 rounded-2xl bg-[#F4F5F7] p-3 dark:bg-slate-800">
              <div>
                <p className="text-lg font-extrabold text-[#1F2937] dark:text-white">
                  {friendsCount}
                </p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Friends
                </p>
              </div>
              <div>
                <p className="text-lg font-extrabold text-[#1F2937] dark:text-white">
                  {roomsCount}
                </p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Rooms
                </p>
              </div>
              <div>
                <p className="text-lg font-extrabold text-[#1F2937] dark:text-white">
                  {myPosts.length}
                </p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Posts
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-4 flex w-full gap-2">
              <button
                id="btn-edit-profile"
                type="button"
                onClick={() => setOverlayView('editProfile')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#0EA5A4] py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-[0.98]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Profile
              </button>
              <button
                type="button"
                onClick={() => setShowIdCard(true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#F4F5F7] py-2.5 text-xs font-bold text-[#1F2937] transition hover:bg-slate-200 dark:bg-slate-800 dark:text-white"
              >
                <QrCode className="h-3.5 w-3.5" />
                Share / Scan
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOverlayView('settings')}
            className="mt-3 flex w-full items-center justify-between rounded-2xl border border-slate-200/70 bg-white px-4 py-3 text-left shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950/70">
                <Settings className="h-4.5 w-4.5" />
              </span>
              <div>
                <p className="text-xs font-bold text-[#1F2937] dark:text-white">
                  {APP_NAME} Settings
                </p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  Private Account, E2EE Backup, Theme &amp; Safety
                </p>
              </div>
            </div>
          </button>
        </div>

        {/* Media Showcase Tabs */}
        <div className="grid grid-cols-3 border-y border-slate-200/70 bg-white text-xs font-bold dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setTab('posts')}
            className={`flex items-center justify-center gap-1.5 border-b-2 py-3 transition ${
              tab === 'posts' ? 'border-[#0EA5A4] text-[#0EA5A4]' : 'border-transparent text-slate-500'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            Posts
          </button>
          <button
            type="button"
            onClick={() => setTab('reels')}
            className={`flex items-center justify-center gap-1.5 border-b-2 py-3 transition ${
              tab === 'reels' ? 'border-[#0EA5A4] text-[#0EA5A4]' : 'border-transparent text-slate-500'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            Reels
          </button>
          <button
            type="button"
            onClick={() => setTab('rooms')}
            className={`flex items-center justify-center gap-1.5 border-b-2 py-3 transition ${
              tab === 'rooms' ? 'border-[#0EA5A4] text-[#0EA5A4]' : 'border-transparent text-slate-500'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Rooms
          </button>
        </div>

        <div className="bg-white pb-10 dark:bg-slate-950">
          {tab === 'posts' &&
            (gridPosts.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-400">
                No posts published yet.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-0.5 p-0.5">
                {gridPosts.map((p) => (
                  <div key={p.id} className="relative aspect-square overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <SafeImage src={p.imageUrl} alt={p.caption} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setMenuPost(p)}
                      className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white"
                      aria-label="Post options"
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'reels' &&
            (reels.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-400">No reels published yet.</p>
            ) : (
              <div className="grid grid-cols-3 gap-0.5 p-0.5">
                {reels.map((r) => (
                  <div key={r.id} className="relative aspect-[3/4] overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <SafeImage src={r.imageUrl} alt={r.caption} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setMenuPost(r)}
                      className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white"
                      aria-label="Reel options"
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'rooms' &&
            (state.libraryRooms.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-xs text-slate-400">No 3D Library rooms yet.</p>
                <button
                  type="button"
                  onClick={() => {
                    setOverlayView('none');
                    setActiveTab('library');
                  }}
                  className="mt-3 rounded-full bg-[#0EA5A4] px-4 py-2 text-xs font-bold text-white"
                >
                  Open Library Studio
                </button>
              </div>
            ) : (
              <div className="space-y-2 p-4">
                {state.libraryRooms.map((rm) => (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => {
                      setOverlayView('none');
                      setActiveTab('library');
                    }}
                    className="flex w-full items-center justify-between rounded-2xl border border-slate-100 bg-[#F4F5F7]/70 p-3.5 text-left dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#1F2937] dark:text-white">{rm.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {rm.shelves.length} shelves • {rm.visibility}
                      </p>
                    </div>
                    <BookOpen className="h-4.5 w-4.5 text-[#0EA5A4]" />
                  </button>
                ))}
              </div>
            ))}
        </div>
      </PullToRefresh>

      {/* Own Post ⋮ Menu */}
      {menuPost && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs"
          onClick={() => setMenuPost(null)}
        >
          <div
            className="safe-bottom w-full max-w-md space-y-1.5 rounded-t-3xl bg-white p-4 shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                const target = menuPost;
                setMenuPost(null);
                setAudiencePost(target);
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
            >
              <Shield className="h-4.5 w-4.5 text-[#0EA5A4]" />
              Edit Audience
            </button>
            <button
              type="button"
              onClick={() => {
                const id = menuPost.id;
                setMenuPost(null);
                void deleteFeedPost(id);
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <Trash2 className="h-4.5 w-4.5" />
              Delete Post
            </button>
            <button
              type="button"
              onClick={() => setMenuPost(null)}
              className="w-full py-2.5 text-center text-xs font-bold text-slate-500"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <AudienceModal
        open={Boolean(audiencePost)}
        onClose={() => setAudiencePost(null)}
        initialVisibility={audiencePost?.visibility ?? 'public'}
        initialAllowedUids={audiencePost?.allowedUids ?? []}
        title="Edit Post Audience"
        onSave={async (nextVis, nextAllowed) => {
          if (audiencePost) {
            await updatePostAudience(audiencePost.id, nextVis, nextAllowed);
          }
        }}
      />

      <IdCardModal open={showIdCard} onClose={() => setShowIdCard(false)} />
    </div>
  );
};
