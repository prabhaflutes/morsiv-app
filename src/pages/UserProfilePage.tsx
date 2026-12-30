import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Copy,
  Film,
  Grid3X3,
  Lock,
  MessageCircle,
  Phone,
  UserMinus,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { SafeImage } from '../components/SafeImage';
import { Library3DScene } from '../components/library/Library3DScene';
import { PostDetailModal } from '../components/modals/PostDetailModal';
import { fetchVisibleLibraryRoomsForUser } from '../services/libraryService';
import { formatUserPresence } from '../services/presenceService';
import type { FeedPost, LibraryRoom } from '../types';

export const UserProfilePage: React.FC = () => {
  const {
    state,
    viewedUserId,
    setOverlayView,
    openOrCreateDirectChat,
    sendFriendRequest,
    cancelFriendRequest,
    removeFriend,
    startCall,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'posts' | 'reels' | 'rooms'>('posts');
  const [rooms, setRooms] = useState<LibraryRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [detailPost, setDetailPost] = useState<FeedPost | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const me = state.currentUser;
  const user = useMemo(
    () => state.users.find((u) => u.id === viewedUserId) ?? null,
    [state.users, viewedUserId]
  );

  const isMe = Boolean(me && user && me.id === user.id);
  const isFriend = Boolean(user?.isFriend);
  const isPrivateAccount = Boolean(
    user?.isPrivateProfile ?? user?.settings?.privacy?.isPrivateProfile
  );
  const canMessageDirect = isMe || isFriend || !isPrivateAccount;

  useEffect(() => {
    if (!user || !me) return;
    let active = true;
    fetchVisibleLibraryRoomsForUser(user.id, me.id, isFriend)
      .then((res) => {
        if (!active) return;
        setRooms(res);
        setActiveRoomId(res[0]?.id ?? null);
      })
      .catch(() => {
        if (active) setRooms([]);
      });
    return () => {
      active = false;
    };
  }, [user?.id, me?.id, isFriend]);

  if (!user) {
    return (
      <div className="flex h-full flex-col bg-white dark:bg-slate-950">
        <header className="safe-top flex items-center gap-3 border-b border-slate-100 px-4 pb-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setOverlayView('none')}
            className="rounded-full p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-base font-extrabold text-[#1F2937] dark:text-white">Profile</h1>
        </header>
        <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-slate-500">
          User not found.
        </div>
      </div>
    );
  }

  // Per-post visibility check: `state.feedPosts` already enforces individual post visibility
  // (public posts by private users ARE visible; specific/private posts by public users stay hidden).
  const userPosts = state.feedPosts.filter((p) => p.authorId === user.id);
  const gridPosts = userPosts.filter((p) => p.mediaType !== 'reel');
  const reels = userPosts.filter((p) => p.mediaType === 'reel');
  const activeRoom = rooms.find((r) => r.id === activeRoomId) ?? rooms[0] ?? null;

  const age = (() => {
    if (!user.settings?.privacy?.showAge || !user.dob) return null;
    const birth = new Date(user.dob);
    if (Number.isNaN(birth.getTime())) return null;
    const diff = Date.now() - birth.getTime();
    return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
  })();

  const handleCopyId = async () => {
    const label = `@${user.username} • #${user.numericId}`;
    try {
      await navigator.clipboard.writeText(label);
    } catch {
      // Ignore
    }
    setCopiedId(true);
    showToast(`Copied ${label}`);
    window.setTimeout(() => setCopiedId(false), 1600);
  };

  const handleContactAction = async () => {
    if (user.hasPendingOutgoing) {
      await cancelFriendRequest(user.id);
    } else if (canMessageDirect) {
      setOverlayView('none');
      await openOrCreateDirectChat(user.id);
    } else {
      await sendFriendRequest(user);
    }
  };

  return (
    <div className="fixed inset-0 z-40 mx-auto flex max-w-md flex-col bg-white dark:bg-slate-950">
      <header className="safe-top flex items-center justify-between border-b border-slate-100 px-4 pb-3 dark:border-slate-800">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setOverlayView('none')}
            className="rounded-full p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold text-[#1F2937] dark:text-white">
              @{user.username}
            </h1>
            <p className="text-[10.5px] font-medium text-slate-400">
              {formatUserPresence(user).label || (isPrivateAccount ? 'Private Account' : 'Public Profile')}
            </p>
          </div>
        </div>
        {canMessageDirect && !isMe && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void startCall(user, 'audio')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#F4F5F7] text-[#1F2937] dark:bg-slate-800 dark:text-slate-100"
              aria-label="Voice Call"
            >
              <Phone className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void startCall(user, 'video')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950"
              aria-label="Video Call"
            >
              <Video className="h-4 w-4" />
            </button>
          </div>
        )}
      </header>

      <div className="flex-1 overflow-y-auto pb-8">
        {/* Identity Header */}
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-center gap-4">
            <Avatar
              initial={user.initial}
              bg={user.avatarBg}
              ink={user.avatarInk}
              photoUrl={user.photoUrl}
              size="lg"
              online={formatUserPresence(user).isOnline}
            />
            <div className="grid flex-1 grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-base font-extrabold text-[#1F2937] dark:text-white">
                  {userPosts.length}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Posts</p>
              </div>
              <div>
                <p className="text-base font-extrabold text-[#1F2937] dark:text-white">
                  {rooms.length}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Rooms</p>
              </div>
              <div>
                <p className="text-base font-extrabold text-[#1F2937] dark:text-white">
                  {user.friendIds?.length ?? 0}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Contacts</p>
              </div>
            </div>
          </div>

          <div className="mt-3">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-[#1F2937] dark:text-white">{user.name}</h2>
              {isPrivateAccount && <Lock className="h-3.5 w-3.5 text-amber-500" />}
            </div>
            <button
              type="button"
              onClick={handleCopyId}
              className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0EA5A4]"
            >
              @{user.username} • #{user.numericId}
              {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            </button>
            {user.bio && (
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {user.bio}
              </p>
            )}
            {(user.city || age !== null) && (
              <p className="mt-1 text-[11px] text-slate-400">
                {[user.city, age !== null ? `${age} yrs` : null].filter(Boolean).join(' • ')}
              </p>
            )}
          </div>

          {/* Primary Action Buttons */}
          {!isMe && (
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => void handleContactAction()}
                className={`flex flex-1 items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold shadow-xs transition active:scale-[0.98] ${
                  user.hasPendingOutgoing
                    ? 'border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'bg-[#0EA5A4] text-white'
                }`}
              >
                {user.hasPendingOutgoing ? (
                  <>
                    <Clock className="h-4 w-4" />
                    Requested (Cancel)
                  </>
                ) : canMessageDirect ? (
                  <>
                    <MessageCircle className="h-4 w-4" />
                    Message
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Request to Message
                  </>
                )}
              </button>

              {isFriend ? (
                <button
                  type="button"
                  onClick={() => void removeFriend(user.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-600 dark:bg-rose-950/50 dark:text-rose-300"
                  title="Remove Contact"
                >
                  <UserMinus className="h-4 w-4" />
                  Remove
                </button>
              ) : (
                !isPrivateAccount &&
                !user.hasPendingOutgoing && (
                  <button
                    type="button"
                    onClick={() => void sendFriendRequest(user)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#F4F5F7] px-4 py-2.5 text-xs font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
                  >
                    <Users className="h-4 w-4" />
                    Add
                  </button>
                )
              )}
            </div>
          )}
        </div>

        {/* Private Account notice if no public posts exist either */}
        {!canMessageDirect && userPosts.length === 0 && rooms.length === 0 ? (
          <div className="mx-5 mt-4 flex flex-col items-center rounded-3xl border border-slate-200 bg-[#F4F5F7]/70 px-6 py-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <span className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <Lock className="h-6 w-6" />
            </span>
            <h3 className="text-sm font-extrabold text-[#1F2937] dark:text-white">
              This account is private
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Request to connect with @{user.username} to message them and unlock friends-only posts and library rooms.
            </p>
          </div>
        ) : (
          <>
            {/* Showcase Tabs */}
            <div className="grid grid-cols-3 border-y border-slate-100 text-xs font-bold dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTab('posts')}
                className={`flex items-center justify-center gap-1.5 border-b-2 py-3 transition ${
                  tab === 'posts'
                    ? 'border-[#0EA5A4] text-[#0EA5A4]'
                    : 'border-transparent text-slate-500'
                }`}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                Posts
              </button>
              <button
                type="button"
                onClick={() => setTab('reels')}
                className={`flex items-center justify-center gap-1.5 border-b-2 py-3 transition ${
                  tab === 'reels'
                    ? 'border-[#0EA5A4] text-[#0EA5A4]'
                    : 'border-transparent text-slate-500'
                }`}
              >
                <Film className="h-3.5 w-3.5" />
                Reels
              </button>
              <button
                type="button"
                onClick={() => setTab('rooms')}
                className={`flex items-center justify-center gap-1.5 border-b-2 py-3 transition ${
                  tab === 'rooms'
                    ? 'border-[#0EA5A4] text-[#0EA5A4]'
                    : 'border-transparent text-slate-500'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Rooms
              </button>
            </div>

            {tab === 'posts' && (
              <div className="p-0.5">
                {gridPosts.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-400">No visible posts yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-0.5">
                    {gridPosts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setDetailPost(p)}
                        className="relative aspect-square overflow-hidden bg-slate-100 text-left dark:bg-slate-800"
                      >
                        {p.isTextOnly ? (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0EA5A4] to-[#0E7490] p-2 text-center text-[10px] font-bold text-white line-clamp-4">
                            {p.caption}
                          </div>
                        ) : (
                          <SafeImage src={p.imageUrl} alt={p.caption} className="h-full w-full object-cover" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'reels' && (
              <div className="p-0.5">
                {reels.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-400">No visible reels yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-0.5">
                    {reels.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setDetailPost(r)}
                        className="relative aspect-[3/4] overflow-hidden bg-slate-100 dark:bg-slate-800"
                      >
                        <SafeImage src={r.imageUrl} alt={r.caption} className="h-full w-full object-cover" />
                        <Film className="absolute bottom-1.5 right-1.5 h-3.5 w-3.5 text-white drop-shadow" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'rooms' && (
              <div className="space-y-3 p-4">
                {rooms.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-400">
                    No public library rooms shared yet.
                  </p>
                ) : (
                  <>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {rooms.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setActiveRoomId(r.id)}
                          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold ${
                            activeRoom?.id === r.id
                              ? 'bg-[#0EA5A4] text-white'
                              : 'bg-[#F4F5F7] text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {r.name}
                        </button>
                      ))}
                    </div>
                    {activeRoom && (
                      <Library3DScene
                        room={activeRoom}
                        selectedShelfId={null}
                        onSelectShelf={(sh) => showToast(`Shelf: ${sh.name} (${sh.items.length} items)`)}
                        onSelectItem={(_, item) => showToast(`${item.title}`)}
                        onFallbackTo2D={() => showToast('3D view unavailable on this device')}
                      />
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <PostDetailModal post={detailPost} onClose={() => setDetailPost(null)} />
    </div>
  );
};
