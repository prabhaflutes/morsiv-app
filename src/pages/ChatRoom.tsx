import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Ban,
  Check,
  CheckCheck,
  Copy,
  Library,
  Lock,
  Mic,
  MoreVertical,
  Pause,
  Phone,
  Play,
  Reply,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  Undo2,
  User,
  UserMinus,
  Video,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChatMessage, SharedLibraryCard, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { MediaTypeIcon } from '../components/MediaBadge';
import { SecurityCodeModal } from '../components/modals/SecurityCodeModal';
import { formatUserPresence } from '../services/presenceService';
import { hapticLight } from '../utils/haptics';

export const ChatRoom: React.FC = () => {
  const {
    state,
    settings,
    activeChatId,
    setActiveChatId,
    sendMessage,
    unsendMessage,
    deleteMessageForMe,
    deleteChatForMe,
    deleteChatCompletely,
    removeFriend,
    blockUser,
    sendVoiceNote,
    startCall,
    setActiveTab,
    setLibraryScope,
    openSharedCard,
    openUserProfile,
    showToast,
  } = useApp();

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteChatModal, setDeleteChatModal] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [actionMsg, setActionMsg] = useState<ChatMessage | null>(null);
  const [replyTarget, setReplyTarget] = useState<{ id: string; senderName: string; text: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const pressTimerRef = useRef<number | null>(null);

  const chat = state.chats.find((c) => c.id === activeChatId);
  const myUid = state.currentUser?.id;

  const peerId = useMemo(() => {
    if (!chat || chat.isGroup || !myUid) return null;
    return chat.memberIds.find((id) => id !== myUid) ?? null;
  }, [chat, myUid]);

  const peerUser = useMemo<UserProfile | null>(() => {
    if (!peerId) return null;
    return state.users.find((u) => u.id === peerId) ?? null;
  }, [peerId, state.users]);

  const fallbackPeer: UserProfile | null = useMemo(() => {
    if (peerUser || !chat || !peerId) return peerUser;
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
  }, [peerUser, chat, peerId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat?.messages.length]);

  useEffect(() => {
    if (!recording) {
      setRecordSec(0);
      return;
    }
    const id = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  if (!chat) return null;

  const peerLacksKey = !chat.isGroup && peerUser && !peerUser.e2ee?.publicKeyJwk;

  const handleOpenPeerProfile = () => {
    if (!peerId) return;
    setActiveChatId(null);
    openUserProfile(peerId);
  };

  const handleOpenCard = (card: SharedLibraryCard) => {
    void openSharedCard(card);
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    hapticLight();
    const ok = await sendMessage(chat.id, trimmed, undefined, replyTarget ?? undefined);
    if (ok) {
      setDraft('');
      setReplyTarget(null);
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    setSending(false);
  };

  const handleToggleRecord = () => {
    if (recording) {
      void sendVoiceNote(chat.id, recordSec || 2);
      setRecording(false);
      showToast('Voice note sent');
    } else {
      setRecording(true);
    }
  };

  const startLongPress = (msg: ChatMessage) => {
    if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
    pressTimerRef.current = window.setTimeout(() => {
      hapticLight();
      setActionMsg(msg);
    }, 420);
  };

  const cancelLongPress = () => {
    if (pressTimerRef.current) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  return (
    <div className="safe-top safe-bottom fixed inset-0 z-40 mx-auto flex max-w-md flex-col bg-[#FBF8F3] dark:bg-slate-950">
      {/* Chat Header — Tapping photo OR name opens UserProfilePage */}
      <header className="flex items-center gap-2.5 border-b border-slate-200/70 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setActiveChatId(null)}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#1F2937] hover:bg-[#F4F5F7] dark:text-white dark:hover:bg-slate-800"
          aria-label="Back to chats"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={handleOpenPeerProfile}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          aria-label={`Open ${chat.name}'s profile`}
        >
          <Avatar
            initial={chat.initial}
            bg={chat.avatarBg}
            ink={chat.avatarInk}
            photoUrl={chat.photoUrl}
            size="sm"
            online={!chat.isGroup && formatUserPresence(peerUser).isOnline}
          />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-bold text-[#1F2937] dark:text-white">
              {chat.name}
            </h2>
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {!chat.isGroup && peerUser
                ? formatUserPresence(peerUser).label || chat.handle
                : chat.handle}
            </p>
          </div>
        </button>

        {!chat.isGroup && fallbackPeer && (
          <>
            <button
              type="button"
              onClick={() => void startCall(fallbackPeer, 'audio', chat.id)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#0EA5A4] hover:bg-[#E6F6F6] dark:hover:bg-teal-950"
              aria-label="Voice call"
            >
              <Phone className="h-[19px] w-[19px]" />
            </button>
            <button
              type="button"
              onClick={() => void startCall(fallbackPeer, 'video', chat.id)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#0EA5A4] hover:bg-[#E6F6F6] dark:hover:bg-teal-950"
              aria-label="Video call"
            >
              <Video className="h-5 w-5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-[#F4F5F7] dark:hover:bg-slate-800"
          aria-label="Chat options"
        >
          <MoreVertical className="h-4.5 w-4.5" />
        </button>
      </header>

      {/* Optional live strip */}
      {(chat.coScrolling || chat.syncedLabel) && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 bg-[#E6F6F6]/80 px-4 py-2 text-[11px] font-bold text-[#0B8786] dark:border-slate-800 dark:bg-teal-950/60 dark:text-teal-300">
          <span className="flex items-center gap-1.5 truncate">
            {chat.coScrolling ? (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-live-dot" />
                Live Co-Scrolling now
              </>
            ) : (
              <>
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {chat.syncedLabel}
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveChatId(null);
              if (chat.coScrolling) {
                setActiveTab('feed');
              } else {
                setLibraryScope('synced');
                setActiveTab('library');
              }
            }}
            className="shrink-0 rounded-full bg-[#0EA5A4] px-3 py-1 text-[11px] font-bold text-white"
          >
            {chat.coScrolling ? 'Join Feed' : 'Open Sync'}
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {!chat.isGroup && (
          <button
            type="button"
            onClick={() => setSecurityOpen(true)}
            className="mx-auto flex max-w-[300px] items-center justify-center gap-1.5 rounded-2xl bg-amber-50/90 px-3 py-2 text-center text-[10.5px] font-medium leading-snug text-amber-800 shadow-2xs dark:bg-amber-950/40 dark:text-amber-200"
          >
            <Lock className="h-3 w-3 shrink-0" />
            <span>
              Messages are end-to-end encrypted. No one outside this chat can read them. Tap to verify.
            </span>
          </button>
        )}

        {peerLacksKey && peerUser && (
          <div className="mx-auto max-w-[300px] rounded-2xl border border-amber-200 bg-white px-3 py-2 text-center text-[11px] text-amber-800 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300">
            Waiting for <span className="font-bold">@{peerUser.username}</span> to update Morsiv to enable end-to-end encryption.
          </div>
        )}

        {chat.messages.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-xs font-semibold text-slate-400">
              No messages yet — say hi or share a shelf!
            </p>
          </div>
        ) : (
          chat.messages.map((msg) => {
            const isMe = msg.senderId === myUid;
            const undecryptable = msg.e2eeState === 'undecryptable';
            const isUnsent = Boolean(msg.unsent);
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                onTouchStart={() => !isUnsent && startLongPress(msg)}
                onTouchEnd={cancelLongPress}
                onTouchMove={cancelLongPress}
                onContextMenu={(e) => {
                  if (isUnsent) return;
                  e.preventDefault();
                  setActionMsg(msg);
                }}
              >
                {chat.isGroup && !isMe && (
                  <span className="mb-0.5 ml-2 text-[10px] font-bold text-slate-500">
                    {msg.senderName}
                  </span>
                )}

                {isUnsent ? (
                  <div className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/80 px-3.5 py-2 text-xs italic text-slate-400 dark:border-slate-800 dark:bg-slate-900">
                    <Undo2 className="h-3 w-3" />
                    Message unsent
                  </div>
                ) : msg.sharedCard ? (
                  <button
                    type="button"
                    onClick={() => handleOpenCard(msg.sharedCard!)}
                    className="w-[248px] overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="relative h-28 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <img
                        src={msg.sharedCard.thumbnail}
                        alt={msg.sharedCard.title}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-slate-900/65 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                        {msg.sharedCard.kind === 'shelf' || msg.sharedCard.kind === 'room' ? (
                          <Library className="h-3 w-3" />
                        ) : (
                          msg.sharedCard.mediaType && (
                            <MediaTypeIcon type={msg.sharedCard.mediaType} className="h-3 w-3" />
                          )
                        )}
                        {msg.sharedCard.kind === 'room'
                          ? '3D Library Room'
                          : msg.sharedCard.kind === 'shelf'
                            ? 'Shared Shelf'
                            : 'Library Book'}
                      </span>
                    </div>
                    <div className="p-2.5">
                      <p className="truncate text-sm font-bold text-[#1F2937] dark:text-white">
                        {msg.sharedCard.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {msg.sharedCard.subtitle}
                      </p>
                      <p className="mt-1.5 text-[11px] font-bold text-[#0EA5A4]">
                        Tap to open in Library →
                      </p>
                    </div>
                  </button>
                ) : msg.voiceNote ? (
                  <div
                    className={`flex w-[220px] items-center gap-2.5 rounded-2xl px-3 py-2.5 shadow-xs ${
                      isMe ? 'bg-[#0EA5A4] text-white' : 'bg-white text-[#1F2937] dark:bg-slate-800 dark:text-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setPlayingVoiceId((p) => (p === msg.id ? null : msg.id))}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        isMe ? 'bg-white/25 text-white' : 'bg-[#E6F6F6] text-[#0EA5A4]'
                      }`}
                    >
                      {playingVoiceId === msg.id ? (
                        <Pause className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" />
                      )}
                    </button>
                    <div className="flex flex-1 items-center gap-[3px]">
                      {msg.voiceNote.waveform.map((h, i) => (
                        <span
                          key={i}
                          className={`w-[3px] rounded-full ${
                            isMe ? 'bg-white/80' : 'bg-[#0EA5A4]/75'
                          }`}
                          style={{ height: `${Math.max(5, Math.round((h / 100) * 24))}px` }}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] font-bold tabular-nums opacity-85">
                      0:{String(msg.voiceNote.durationSec).padStart(2, '0')}
                    </span>
                  </div>
                ) : (
                  <div
                    onClick={() => setActionMsg(msg)}
                    className={`max-w-[78%] cursor-pointer rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-snug shadow-xs ${
                      undecryptable
                        ? 'border border-amber-200 bg-amber-50 italic text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                        : isMe
                          ? 'rounded-br-md bg-[#0EA5A4] text-white'
                          : 'rounded-bl-md bg-white text-[#1F2937] dark:bg-slate-800 dark:text-white'
                    }`}
                  >
                    {msg.replyTo && (
                      <div
                        className={`mb-1.5 rounded-xl border-l-2 px-2 py-1 text-[10.5px] ${
                          isMe
                            ? 'border-white/70 bg-white/15 text-white/90'
                            : 'border-[#0EA5A4] bg-[#F4F5F7] text-slate-600 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <p className="font-bold">{msg.replyTo.senderName}</p>
                        <p className="truncate opacity-85">{msg.replyTo.text}</p>
                      </div>
                    )}
                    {msg.imageUrl && !undecryptable && (
                      <img
                        src={msg.imageUrl}
                        alt="Encrypted attachment"
                        className="mb-1.5 max-h-52 w-full rounded-xl object-cover"
                      />
                    )}
                    {undecryptable ? (
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <Lock className="h-3 w-3 shrink-0" />
                        Encrypted with a previous security key
                      </span>
                    ) : (
                      msg.text
                    )}
                  </div>
                )}

                <div className="mt-0.5 flex items-center gap-1 px-1 text-[10px] text-slate-400">
                  {!isUnsent && msg.e2eeState === 'encrypted' && (
                    <Lock className="h-2.5 w-2.5 text-[#0EA5A4]" />
                  )}
                  <span>{msg.timestamp}</span>
                  {isMe && !isUnsent && (() => {
                    const deliveredTo = Array.isArray(msg.deliveredTo) ? msg.deliveredTo : [];
                    const readBy = Array.isArray(msg.readBy) ? msg.readBy : [];
                    const otherDelivered = deliveredTo.some((id) => id !== myUid);
                    const otherRead = readBy.some((id) => id !== myUid);
                    const canShowRead =
                      settings.privacy.readReceipts !== false &&
                      (!peerUser || peerUser.settings?.privacy?.readReceipts !== false);
                    if (otherRead && canShowRead) {
                      return <CheckCheck className="h-3.5 w-3.5 text-[#0D6E68] dark:text-[#22A699]" />;
                    }
                    if (otherDelivered) {
                      return <CheckCheck className="h-3.5 w-3.5 text-slate-400" />;
                    }
                    return <Check className="h-3 w-3 text-slate-400" />;
                  })()}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Reply Bar */}
      {replyTarget && (
        <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 bg-[#E6F6F6]/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-teal-950/40">
          <div className="min-w-0 flex-1 border-l-2 border-[#0EA5A4] pl-2.5">
            <p className="font-bold text-[#0EA5A4]">Replying to {replyTarget.senderName}</p>
            <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
              {replyTarget.text}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReplyTarget(null)}
            className="rounded-full p-1 text-slate-500 hover:bg-white/60"
            aria-label="Cancel reply"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 border-t border-slate-200/70 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900"
      >
        {recording ? (
          <div className="flex flex-1 items-center gap-2 rounded-full bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-600">
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-live-dot" />
            <span>Recording voice note… 0:{String(recordSec).padStart(2, '0')}</span>
          </div>
        ) : (
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !settings.appearance.enterSendsMessage) {
                e.preventDefault();
              }
            }}
            placeholder={`Message ${chat.name}...`}
            className="flex-1 rounded-full bg-[#F4F5F7] px-4 py-2.5 text-sm text-[#1F2937] outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-[#0EA5A4]/30 dark:bg-slate-800 dark:text-white"
          />
        )}

        <button
          type="button"
          onClick={handleToggleRecord}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
            recording
              ? 'bg-rose-500 text-white'
              : 'bg-[#F4F5F7] text-[#1F2937] hover:bg-slate-200 dark:bg-slate-800 dark:text-white'
          }`}
          aria-label={recording ? 'Stop and send voice note' : 'Record voice note'}
        >
          {recording ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
        </button>

        {!recording && (
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0EA5A4] text-white shadow-xs disabled:opacity-40"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        )}
      </form>

      {/* Message Action Sheet (Reply / Copy / Unsend / Delete for me) */}
      {actionMsg && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs"
          onClick={() => setActionMsg(null)}
        >
          <div
            className="safe-bottom w-full max-w-md space-y-1.5 rounded-t-3xl bg-white p-4 shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            {actionMsg.text && actionMsg.e2eeState !== 'undecryptable' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTarget({
                      id: actionMsg.id,
                      senderName: actionMsg.senderName,
                      text: actionMsg.text ?? '',
                    });
                    setActionMsg(null);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
                >
                  <Reply className="h-4.5 w-4.5 text-[#0EA5A4]" />
                  Reply
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(actionMsg.text ?? '');
                    } catch {
                      // Ignore
                    }
                    showToast('Copied message');
                    setActionMsg(null);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
                >
                  <Copy className="h-4.5 w-4.5 text-[#0EA5A4]" />
                  Copy Text
                </button>
              </>
            )}

            {actionMsg.senderId === myUid && (
              <button
                type="button"
                onClick={() => {
                  const id = actionMsg.id;
                  setActionMsg(null);
                  void unsendMessage(chat.id, id);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
              >
                <Undo2 className="h-4.5 w-4.5" />
                Unsend for everyone
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const id = actionMsg.id;
                setActionMsg(null);
                void deleteMessageForMe(chat.id, id);
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <Trash2 className="h-4.5 w-4.5" />
              Delete for me
            </button>

            <button
              type="button"
              onClick={() => setActionMsg(null)}
              className="w-full py-2.5 text-center text-xs font-bold text-slate-500"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Chat ⋮ Menu */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="safe-bottom w-full max-w-md space-y-1.5 rounded-t-3xl bg-white p-4 shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            {peerId && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  handleOpenPeerProfile();
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
              >
                <User className="h-4.5 w-4.5 text-[#0EA5A4]" />
                View Profile
              </button>
            )}
            {!chat.isGroup && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSecurityOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#E6F6F6] px-4 py-3 text-sm font-bold text-[#0EA5A4] dark:bg-teal-950/60"
              >
                <ShieldCheck className="h-4.5 w-4.5" />
                Verify Security Code
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setDeleteChatModal(true);
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <Trash2 className="h-4.5 w-4.5" />
              Delete Chat
            </button>
            {peerUser?.isFriend && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void removeFriend(peerUser.id);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-rose-600 dark:bg-slate-800 dark:text-rose-300"
              >
                <UserMinus className="h-4.5 w-4.5" />
                Delete Contact / Remove Friend
              </button>
            )}
            {peerId && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setActiveChatId(null);
                  void blockUser(peerId);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-rose-600 dark:bg-slate-800 dark:text-rose-300"
              >
                <Ban className="h-4.5 w-4.5" />
                Block User
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="w-full py-2.5 text-center text-xs font-bold text-slate-500"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Delete Chat Choice Modal */}
      {deleteChatModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-5"
          onClick={() => setDeleteChatModal(false)}
        >
          <div
            className="w-full max-w-xs space-y-2.5 rounded-3xl bg-white p-5 text-center shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-[#1F2937] dark:text-white">
              Delete Chat?
            </h3>
            <p className="text-xs text-slate-500">
              Choose to remove it only for you or delete every message for everyone.
            </p>
            <button
              type="button"
              onClick={() => {
                setDeleteChatModal(false);
                void deleteChatForMe(chat.id);
              }}
              className="w-full rounded-2xl bg-[#F4F5F7] py-2.5 text-xs font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
            >
              Delete for me
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteChatModal(false);
                void deleteChatCompletely(chat.id);
              }}
              className="w-full rounded-2xl bg-rose-600 py-2.5 text-xs font-bold text-white"
            >
              Delete chat completely
            </button>
            <button
              type="button"
              onClick={() => setDeleteChatModal(false)}
              className="w-full py-1.5 text-xs font-bold text-slate-400"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <SecurityCodeModal
        open={securityOpen}
        onClose={() => setSecurityOpen(false)}
        peer={peerUser}
      />
    </div>
  );
};
