import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Ban,
  Check,
  CheckCheck,
  MessageSquarePlus,
  Phone,
  QrCode,
  Search,
  Trash2,
  User,
  UserMinus,
  Users,
  Video,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { useApp } from '../context/AppContext';
import type { ChatFolder, ChatThread, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { PullToRefresh } from '../components/PullToRefresh';
import { StoriesBar } from '../components/stories/StoriesBar';
import { IdCardModal } from '../components/modals/IdCardModal';
import { formatUserPresence } from '../services/presenceService';

const FOLDERS: ChatFolder[] = ['All', 'Friends', 'Groups', 'Calls', 'Requests'];

export const ChatsPage: React.FC = () => {
  const {
    state,
    dataHydrated,
    setActiveChatId,
    setActiveTab,
    setOverlayView,
    openUserProfile,
    triggerRefresh,
    startCall,
    acceptFriendRequest,
    declineFriendRequest,
    deleteChatForMe,
    deleteChatCompletely,
    removeFriend,
    blockUser,
    createGroupChat,
    openOrCreateDirectChat,
  } = useApp();
  const [folder, setFolder] = useState<ChatFolder>('All');
  const [query, setQuery] = useState('');
  const [showIdCard, setShowIdCard] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [menuChat, setMenuChat] = useState<ChatThread | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);

  const me = state.currentUser;
  const incomingRequests = state.friendRequests.filter(
    (r) => r.status === 'pending' && r.toUid === me?.id
  );
  const friends = state.users.filter((u) => u.isFriend);

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^[@#]/, '');
    return state.chats.filter((chat) => {
      if (folder === 'Friends' && chat.folder !== 'Friends') return false;
      if (folder === 'Groups' && chat.folder !== 'Groups') return false;
      if (folder === 'Requests') return false;
      if (
        folder === 'Calls' &&
        !chat.activeCallCount &&
        chat.previewType !== 'missed_video' &&
        chat.previewType !== 'missed_voice'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        chat.name.toLowerCase().includes(q) ||
        chat.handle.toLowerCase().includes(q) ||
        state.users.some(
          (u) => chat.memberIds.includes(u.id) && u.numericId.includes(q)
        )
      );
    });
  }, [state.chats, state.users, folder, query]);

  const peerForChat = (chat: ChatThread): UserProfile => {
    const peerId = chat.memberIds.find((id) => id !== me?.id) ?? chat.id;
    const found = state.users.find((u) => u.id === peerId);
    if (found) return found;
    return {
      id: peerId,
      name: chat.name,
      username: chat.handle.replace(/^@/, ''),
      numericId: '000000',
      initial: chat.initial,
      avatarBg: chat.avatarBg,
      avatarInk: chat.avatarInk,
      photoUrl: chat.photoUrl,
      online: chat.online,
      bio: '',
    };
  };

  const handleQuickCall = (chat: ChatThread, mode: 'voice' | 'video', e: React.MouseEvent) => {
    e.stopPropagation();
    void startCall(peerForChat(chat), mode === 'video' ? 'video' : 'audio', chat.id);
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim() || groupMembers.length === 0) return;
    await createGroupChat(groupName.trim(), groupMembers);
    setGroupName('');
    setGroupMembers([]);
    setShowGroupModal(false);
  };

  return (
    <PullToRefresh onRefresh={triggerRefresh} className="flex h-full flex-col bg-white pb-24 dark:bg-slate-950">
      {/* Header matching Morsiv layout */}
      <header className="flex items-center justify-between px-5 pt-5 pb-3.5">
        <div className="flex items-center gap-2.5">
          {me && (
            <button
              id="btn-open-profile-chats"
              type="button"
              onClick={() => setOverlayView('profile')}
              className="rounded-full transition active:scale-95"
              aria-label="Open My Profile"
            >
              <Avatar
                initial={me.initial}
                bg={me.avatarBg}
                ink={me.avatarInk}
                photoUrl={me.photoUrl}
                size="sm"
                online={me.settings?.privacy?.onlineStatus ?? true}
              />
            </button>
          )}
          <h1 className="text-[26px] font-extrabold tracking-tight text-[#1F2937] dark:text-white">
            {APP_NAME}
          </h1>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setShowGroupModal(true)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#1F2937] transition hover:bg-[#F4F5F7]"
            aria-label="New group chat"
            title="New Group"
          >
            <Users className="h-[20px] w-[20px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={() => {
              const first = state.chats[0];
              if (first) {
                void startCall(peerForChat(first), 'video', first.id);
              } else {
                setActiveTab('search');
              }
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#1F2937] transition hover:bg-[#F4F5F7] dark:text-white dark:hover:bg-slate-800"
            aria-label="Start quick video call"
          >
            <Video className="h-[22px] w-[22px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={() => {
              const first = state.chats[0];
              if (first) {
                void startCall(peerForChat(first), 'audio', first.id);
              } else {
                setActiveTab('search');
              }
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#1F2937] transition hover:bg-[#F4F5F7] dark:text-white dark:hover:bg-slate-800"
            aria-label="Start quick voice call"
          >
            <Phone className="h-[20px] w-[20px]" strokeWidth={1.85} />
          </button>
        </div>
      </header>

      {/* Instagram-style 24h Stories tray directly above Search chats */}
      <StoriesBar />

      {/* Search bar + QR ID card trigger */}
      <div className="px-4">
        <div className="flex items-center gap-2.5 rounded-full bg-[#F4F5F7] px-4 py-3 dark:bg-slate-900">
          <Search className="h-[18px] w-[18px] shrink-0 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats, @username, or #ID"
            className="w-full bg-transparent text-[14px] text-[#1F2937] placeholder:text-slate-400 outline-none dark:text-white"
          />
          <button
            id="btn-open-id-card"
            type="button"
            onClick={() => setShowIdCard(true)}
            className="shrink-0 rounded-lg p-1 text-[#1F2937] transition hover:bg-slate-200/70"
            aria-label="Open My ID Card"
          >
            <QrCode className="h-[19px] w-[19px]" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Folder pills */}
      <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto px-4 pb-2 no-scrollbar">
        {FOLDERS.map((item) => {
          const active = folder === item;
          const reqCount = item === 'Requests' ? incomingRequests.length : 0;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setFolder(item)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition ${
                active
                  ? 'bg-[#0EA5A4] text-white shadow-xs'
                  : 'bg-[#F4F5F7] text-[#1F2937] hover:bg-slate-200/70'
              }`}
            >
              {item}
              {reqCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    active ? 'bg-white/25 text-white' : 'bg-[#E07A5F] text-white'
                  }`}
                >
                  {reqCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Requests Folder */}
      {folder === 'Requests' ? (
        <div className="mt-2 flex-1 space-y-2 px-4">
          {incomingRequests.length === 0 ? (
            <div className="rounded-3xl bg-[#F4F5F7] px-6 py-14 text-center">
              <p className="text-sm font-bold text-[#1F2937]">No pending friend requests</p>
              <p className="mt-1 text-xs text-slate-500">
                Share your @{me?.username} or #{me?.numericId} to connect with friends.
              </p>
              <button
                type="button"
                onClick={() => setShowIdCard(true)}
                className="mt-4 rounded-full bg-[#0EA5A4] px-4 py-2 text-xs font-bold text-white"
              >
                Show My ID Card
              </button>
            </div>
          ) : (
            incomingRequests.map((req) => (
              <div
                key={req.id}
                className="flex items-center gap-3 rounded-3xl border border-slate-100 bg-[#F4F5F7]/75 p-3.5"
              >
                <button
                  type="button"
                  onClick={() => openUserProfile(req.fromUid)}
                  className="shrink-0 rounded-full"
                  aria-label={`View ${req.fromName}'s profile`}
                >
                  <Avatar
                    initial={req.fromInitial}
                    bg={req.fromAvatarBg}
                    ink={req.fromAvatarInk}
                    photoUrl={req.fromPhotoUrl}
                    size="md"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => openUserProfile(req.fromUid)}
                    className="block max-w-full text-left"
                  >
                    <p className="truncate text-[15px] font-bold text-[#1F2937]">{req.fromName}</p>
                    <p className="truncate text-xs font-medium text-[#0EA5A4]">
                      @{req.fromUsername} • #{req.fromNumericId}
                    </p>
                  </button>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await acceptFriendRequest(req.id);
                        await openOrCreateDirectChat(req.fromUid);
                      }}
                      className="rounded-full bg-[#0EA5A4] px-3.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => declineFriendRequest(req.id)}
                      className="rounded-full bg-white px-3.5 py-1.5 text-[11px] font-bold text-slate-600"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* Live Chat List */
        <div className="mt-1 flex-1 divide-y divide-slate-100">
          {!dataHydrated ? (
            <div className="space-y-3 px-4 py-4">
              {[1, 2, 3].map((k) => (
                <div key={k} className="flex animate-pulse items-center gap-3">
                  <div className="h-12 w-12 rounded-full bg-slate-200 dark:bg-slate-800" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-36 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-52 rounded bg-slate-100 dark:bg-slate-800/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredChats.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-3xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950/70">
                <MessageSquarePlus className="h-7 w-7" />
              </div>
              <p className="text-sm font-extrabold text-[#1F2937] dark:text-white">
                No chats yet on {APP_NAME}
              </p>
              <p className="mx-auto mt-1 max-w-[240px] text-xs text-slate-500 dark:text-slate-400">
                Search by @username or #ID to add friends and start real-time messaging.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('search')}
                className="mt-4 rounded-full bg-[#0EA5A4] px-5 py-2.5 text-xs font-bold text-white shadow-sm"
              >
                Find Friends
              </button>
            </div>
          ) : (
            filteredChats.map((chat) => {
              const peerId = !chat.isGroup
                ? chat.memberIds.find((id) => id !== me?.id) ?? null
                : null;
              const peer = peerId ? state.users.find((u) => u.id === peerId) : null;
              const presence = formatUserPresence(peer);
              const isMineLast = Boolean(chat.lastMessageSenderId && chat.lastMessageSenderId === me?.id);
              const tickStatus = chat.lastMessageStatus ?? 'sent';
              const renderTick = () => {
                if (!isMineLast) return null;
                if (tickStatus === 'read') {
                  return <CheckCheck className="h-3.5 w-3.5 shrink-0 text-[#0D6E68] dark:text-[#22A699]" />;
                }
                if (tickStatus === 'delivered') {
                  return <CheckCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" />;
                }
                return <Check className="h-3.5 w-3.5 shrink-0 text-slate-400" />;
              };
              return (
                <div
                  key={chat.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveChatId(chat.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setMenuChat(chat);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && setActiveChatId(chat.id)}
                  className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-[#F4F5F7]/65 active:bg-[#F4F5F7] dark:hover:bg-slate-900"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (peerId) openUserProfile(peerId);
                    }}
                    className="shrink-0 rounded-full"
                    aria-label={`View ${chat.name}'s profile`}
                  >
                    <Avatar
                      initial={chat.initial}
                      bg={chat.avatarBg}
                      ink={chat.avatarInk}
                      photoUrl={chat.photoUrl}
                      size="md"
                      online={!chat.isGroup && presence.isOnline}
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="truncate text-[16px] font-bold text-[#1F2937] dark:text-white">
                        {chat.name}
                      </span>
                      <span className="shrink-0 text-[13px] font-medium text-slate-500">
                        {chat.handle}
                      </span>
                    </div>

                    {chat.previewType === 'synced' && chat.syncedLabel ? (
                      <div className="mt-1 flex items-center gap-1.5 text-[13px] text-slate-600 dark:text-slate-400">
                        <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        <span className="truncate">{chat.syncedLabel}</span>
                      </div>
                    ) : chat.previewType === 'shared_shelf' ? (
                      <div className="mt-1 flex items-center gap-1 text-[13px] text-slate-600 dark:text-slate-400">
                        {renderTick()}
                        <span className="truncate">{chat.previewText}</span>
                      </div>
                    ) : (
                      <div className="mt-1 flex items-center gap-1 text-[13px] text-slate-500 dark:text-slate-400">
                        {renderTick()}
                        <span className="truncate">{chat.previewText}</span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handleQuickCall(chat, 'voice', e)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0EA5A4] hover:bg-[#E6F6F6] dark:hover:bg-teal-950"
                    aria-label={`Voice call ${chat.name}`}
                  >
                    <Phone className="h-[18px] w-[18px]" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Chat Row Management Menu (right-click / long-press) */}
      {menuChat && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs"
          onClick={() => setMenuChat(null)}
        >
          <div
            className="safe-bottom w-full max-w-md space-y-1.5 rounded-t-3xl bg-white p-4 shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="px-2 pb-1 text-xs font-extrabold text-slate-500">{menuChat.name}</p>
            {!menuChat.isGroup && (
              <button
                type="button"
                onClick={() => {
                  const pid = menuChat.memberIds.find((id) => id !== me?.id);
                  setMenuChat(null);
                  if (pid) openUserProfile(pid);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
              >
                <User className="h-4.5 w-4.5 text-[#0EA5A4]" />
                View Profile
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const id = menuChat.id;
                setMenuChat(null);
                void deleteChatForMe(id);
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
            >
              <Trash2 className="h-4.5 w-4.5 text-amber-600" />
              Delete Chat for Me
            </button>
            <button
              type="button"
              onClick={() => {
                const id = menuChat.id;
                setMenuChat(null);
                void deleteChatCompletely(id);
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <Trash2 className="h-4.5 w-4.5" />
              Delete Chat Completely
            </button>
            {!menuChat.isGroup && (() => {
              const pid = menuChat.memberIds.find((id) => id !== me?.id);
              const u = state.users.find((x) => x.id === pid);
              if (!pid) return null;
              return (
                <>
                  {u?.isFriend && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuChat(null);
                        void removeFriend(pid);
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-rose-600 dark:bg-slate-800 dark:text-rose-300"
                    >
                      <UserMinus className="h-4.5 w-4.5" />
                      Delete Contact
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuChat(null);
                      void blockUser(pid);
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-rose-600 dark:bg-slate-800 dark:text-rose-300"
                  >
                    <Ban className="h-4.5 w-4.5" />
                    Block User
                  </button>
                </>
              );
            })()}
            <button
              type="button"
              onClick={() => setMenuChat(null)}
              className="w-full py-2.5 text-center text-xs font-bold text-slate-500"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* New Group Chat Modal */}
      {showGroupModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setShowGroupModal(false)}
        >
          <form
            onSubmit={handleCreateGroup}
            className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-3 text-base font-extrabold text-[#1F2937]">New Group Chat</h2>
            <input
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (e.g. Weekend Crew)"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white"
            />
            <p className="mt-3 mb-1.5 text-xs font-bold text-slate-600">Select friends</p>
            {friends.length === 0 ? (
              <p className="rounded-2xl bg-[#F4F5F7] py-4 text-center text-xs text-slate-500">
                Add friends in Search first to create a group chat.
              </p>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto">
                {friends.map((u) => {
                  const picked = groupMembers.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() =>
                        setGroupMembers((prev) =>
                          prev.includes(u.id) ? prev.filter((x) => x !== u.id) : [...prev, u.id]
                        )
                      }
                      className={`flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left transition ${
                        picked ? 'bg-[#E6F6F6] ring-1 ring-[#0EA5A4]' : 'bg-[#F4F5F7]'
                      }`}
                    >
                      <Avatar
                        initial={u.initial}
                        bg={u.avatarBg}
                        ink={u.avatarInk}
                        photoUrl={u.photoUrl}
                        size="xs"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#1F2937]">{u.name}</p>
                        <p className="truncate text-[10px] text-slate-500">@{u.username}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="submit"
              disabled={!groupName.trim() || groupMembers.length === 0}
              className="mt-4 w-full rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white disabled:opacity-40"
            >
              Create Group
            </button>
          </form>
        </div>
      )}

      <IdCardModal open={showIdCard} onClose={() => setShowIdCard(false)} />
    </PullToRefresh>
  );
};
