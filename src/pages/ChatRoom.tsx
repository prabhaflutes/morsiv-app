import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Library,
  Loader2,
  Lock,
  Mic,
  MoreVertical,
  Paperclip,
  Pause,
  Phone,
  Play,
  Reply,
  Send,
  ShieldCheck,
  Trash2,
  Undo2,
  User,
  UserMinus,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChatMessage, ChatVoiceNote, SharedLibraryCard, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { MediaTypeIcon } from '../components/MediaBadge';
import { SecurityCodeModal } from '../components/modals/SecurityCodeModal';
import { formatUserPresence } from '../services/presenceService';
import {
  uploadDocumentFile,
  uploadMediaFile,
  uploadVoiceNoteFile,
} from '../services/mediaUploadService';
import { hapticLight } from '../utils/haptics';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return 'File';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function pickSupportedAudioMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore
    }
  }
  return undefined;
}

const VoiceNotePlayer: React.FC<{
  voiceNote: ChatVoiceNote;
  isMe: boolean;
  onError: (msg: string) => void;
}> = ({ voiceNote, isMe, onError }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(voiceNote.durationSec || 1);

  const togglePlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el || !voiceNote.url) {
      onError('Audio unavailable for this older voice note.');
      return;
    }
    if (playing) {
      el.pause();
      setPlaying(false);
      return;
    }
    try {
      await el.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
      onError('Could not play voice note on this device.');
    }
  };

  return (
    <div
      className={`flex w-[238px] items-center gap-2.5 rounded-2xl px-3 py-2.5 shadow-xs ${
        isMe
          ? 'rounded-br-md bg-[#0EA5A4] text-white'
          : 'rounded-bl-md bg-white text-[#1F2937] dark:bg-slate-800 dark:text-white'
      }`}
    >
      {voiceNote.url && (
        <audio
          ref={audioRef}
          src={voiceNote.url}
          preload="metadata"
          playsInline
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (d && Number.isFinite(d)) setDurationSec(Math.max(1, Math.round(d)));
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (el.duration && Number.isFinite(el.duration)) {
              setProgress(Math.min(100, (el.currentTime / el.duration) * 100));
              setCurrentSec(Math.floor(el.currentTime));
            }
          }}
          onEnded={() => {
            setPlaying(false);
            setProgress(0);
            setCurrentSec(0);
          }}
          onError={() => {
            setPlaying(false);
          }}
          className="hidden"
        />
      )}

      <button
        type="button"
        onClick={(e) => void togglePlay(e)}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
          isMe ? 'bg-white/25 text-white' : 'bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950'
        }`}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
      >
        {playing ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="h-4 w-4 translate-x-0.5 fill-current" />
        )}
      </button>

      <div className="flex flex-1 flex-col gap-1">
        <div className="flex h-6 items-center gap-[2.5px]">
          {voiceNote.waveform.slice(0, 20).map((h, i, arr) => {
            const barPct = ((i + 1) / arr.length) * 100;
            const active = barPct <= progress;
            return (
              <span
                key={i}
                className={`w-[3px] rounded-full transition-colors ${
                  isMe
                    ? active
                      ? 'bg-white'
                      : 'bg-white/45'
                    : active
                      ? 'bg-[#0EA5A4]'
                      : 'bg-[#0EA5A4]/35'
                }`}
                style={{ height: `${Math.max(5, Math.round((h / 100) * 22))}px` }}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[10px] font-bold tabular-nums opacity-85">
          <span>
            0:{String(playing ? currentSec : durationSec).padStart(2, '0')}
          </span>
          {!voiceNote.url && <span className="italic opacity-75">No audio</span>}
        </div>
      </div>
    </div>
  );
};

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
    openSharedCard,
    openUserProfile,
    pushBackHandler,
    showToast,
  } = useApp();

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingPct, setUploadingPct] = useState<number | null>(null);
  const [uploadingLabel, setUploadingLabel] = useState('');

  // Real MediaRecorder state
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recStreamRef = useRef<MediaStream | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recMimeRef = useRef<string>('');
  const recCancelledRef = useRef<boolean>(false);

  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteChatModal, setDeleteChatModal] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [actionMsg, setActionMsg] = useState<ChatMessage | null>(null);
  const [viewerImageUrl, setViewerImageUrl] = useState<string | null>(null);
  const [viewerZoom, setViewerZoom] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{
    id: string;
    senderName: string;
    text: string;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const pressTimerRef = useRef<number | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  const chat = state.chats.find((c) => c.id === activeChatId);
  const myUid = state.currentUser?.id;

  // Register Android hardware Back handlers for every open sheet/viewer inside ChatRoom
  useEffect(() => {
    if (!viewerImageUrl) return;
    return pushBackHandler(() => {
      setViewerImageUrl(null);
      setViewerZoom(false);
    });
  }, [viewerImageUrl, pushBackHandler]);

  useEffect(() => {
    if (!attachSheetOpen) return;
    return pushBackHandler(() => setAttachSheetOpen(false));
  }, [attachSheetOpen, pushBackHandler]);

  useEffect(() => {
    if (!actionMsg) return;
    return pushBackHandler(() => setActionMsg(null));
  }, [actionMsg, pushBackHandler]);

  useEffect(() => {
    if (!menuOpen) return;
    return pushBackHandler(() => setMenuOpen(false));
  }, [menuOpen, pushBackHandler]);

  useEffect(() => {
    if (!deleteChatModal) return;
    return pushBackHandler(() => setDeleteChatModal(false));
  }, [deleteChatModal, pushBackHandler]);

  // Cleanup recorder tracks on unmount
  useEffect(() => {
    return () => {
      try {
        recCancelledRef.current = true;
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
        recStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {
        // Ignore
      }
    };
  }, []);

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

  const handlePickMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachSheetOpen(false);
    if (!file) return;

    const isVideo = file.type.startsWith('video/');
    setUploadingLabel(isVideo ? 'Uploading video…' : 'Uploading photo…');
    setUploadingPct(1);
    try {
      const res = await uploadMediaFile(file, { onProgress: setUploadingPct });
      if (res.resourceType === 'video') {
        await sendMessage(chat.id, '', undefined, replyTarget ?? undefined, {
          videoUrl: res.secureUrl,
        });
      } else {
        await sendMessage(chat.id, '', res.secureUrl, replyTarget ?? undefined);
      }
      setReplyTarget(null);
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      showToast((err as Error)?.message || 'Media upload failed', 'gold');
    } finally {
      setUploadingPct(null);
      setUploadingLabel('');
    }
  };

  const handlePickDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachSheetOpen(false);
    if (!file) return;

    setUploadingLabel(`Uploading ${file.name}…`);
    setUploadingPct(1);
    try {
      const uploaded = await uploadDocumentFile(file, setUploadingPct);
      await sendMessage(chat.id, '', undefined, replyTarget ?? undefined, {
        fileAttachment: uploaded,
      });
      setReplyTarget(null);
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      showToast((err as Error)?.message || 'Document upload failed', 'gold');
    } finally {
      setUploadingPct(null);
      setUploadingLabel('');
    }
  };

  // Real Android WebView-safe voice note recorder
  const startVoiceRecording = async () => {
    if (recording) return;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        showToast('Voice recording is not supported on this device.', 'gold');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;
      recChunksRef.current = [];
      recCancelledRef.current = false;

      const mime = pickSupportedAudioMime();
      recMimeRef.current = mime || 'audio/webm';
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recChunksRef.current.push(ev.data);
        }
      };

      rec.onstop = async () => {
        const finalSec = Math.max(1, recordSec);
        stream.getTracks().forEach((t) => t.stop());
        recStreamRef.current = null;
        recorderRef.current = null;
        setRecording(false);

        if (recCancelledRef.current || recChunksRef.current.length === 0) {
          recChunksRef.current = [];
          return;
        }

        const blobType = rec.mimeType || recMimeRef.current || 'audio/webm';
        const blob = new Blob(recChunksRef.current, { type: blobType });
        recChunksRef.current = [];
        if (blob.size < 100) return;

        setUploadingLabel('Uploading voice note…');
        setUploadingPct(1);
        try {
          const uploaded = await uploadVoiceNoteFile(blob, blobType, setUploadingPct);
          await sendVoiceNote(
            chat.id,
            uploaded.durationSec ?? finalSec,
            uploaded.url,
            undefined,
            uploaded.mimeType
          );
          bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        } catch (err) {
          showToast((err as Error)?.message || 'Voice note upload failed', 'gold');
        } finally {
          setUploadingPct(null);
          setUploadingLabel('');
        }
      };

      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      void hapticLight();
    } catch (err) {
      const name = (err as Error)?.name || '';
      showToast(
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Microphone permission denied — allow Microphone in Android Settings.'
          : 'Could not start voice recording.',
        'gold'
      );
    }
  };

  const stopAndSendRecording = () => {
    recCancelledRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    recCancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      recStreamRef.current?.getTracks().forEach((t) => t.stop());
      recStreamRef.current = null;
      setRecording(false);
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

  // Filter out any legacy unsent stubs so unsent messages vanish completely
  const visibleMessages = chat.messages.filter((m) => !m.unsent);

  return (
    <div className="safe-top safe-bottom fixed inset-0 z-40 mx-auto flex max-w-md flex-col bg-[#FBF8F3] dark:bg-slate-950">
      {/* Hidden attachment inputs */}
      <input
        ref={mediaInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handlePickMedia}
        className="hidden"
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.json,*/*"
        onChange={handlePickDocument}
        className="hidden"
      />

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

      {/* Upload Progress Strip */}
      {uploadingPct !== null && (
        <div className="border-b border-slate-200/70 bg-[#E6F6F6] px-4 py-2 dark:border-slate-800 dark:bg-teal-950/60">
          <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#0B8786] dark:text-teal-300">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {uploadingLabel}
            </span>
            <span>{uploadingPct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-[#0EA5A4] transition-all duration-150"
              style={{ width: `${uploadingPct}%` }}
            />
          </div>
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

        {visibleMessages.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-xs font-semibold text-slate-400">
              No messages yet — say hi!
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMe = msg.senderId === myUid;
            const undecryptable = msg.e2eeState === 'undecryptable';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                onTouchStart={() => startLongPress(msg)}
                onTouchEnd={cancelLongPress}
                onTouchMove={cancelLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setActionMsg(msg);
                }}
              >
                {chat.isGroup && !isMe && (
                  <span className="mb-0.5 ml-2 text-[10px] font-bold text-slate-500">
                    {msg.senderName}
                  </span>
                )}

                {msg.sharedCard ? (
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
                        {msg.sharedCard.title}
                      </span>
                    </div>
                  </button>
                ) : msg.voiceNote && !undecryptable ? (
                  <div onClick={() => setActionMsg(msg)}>
                    <VoiceNotePlayer
                      voiceNote={msg.voiceNote}
                      isMe={isMe}
                      onError={(m) => showToast(m, 'slate')}
                    />
                  </div>
                ) : msg.fileAttachment && !undecryptable ? (
                  <a
                    href={msg.fileAttachment.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={`flex max-w-[260px] items-center gap-3 rounded-2xl border p-3 shadow-xs transition active:scale-[0.98] ${
                      isMe
                        ? 'rounded-br-md border-teal-500/40 bg-[#0EA5A4] text-white'
                        : 'rounded-bl-md border-slate-200 bg-white text-[#1F2937] dark:border-slate-700 dark:bg-slate-800 dark:text-white'
                    }`}
                  >
                    <span
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isMe ? 'bg-white/20 text-white' : 'bg-[#E6F6F6] text-[#0EA5A4]'
                      }`}
                    >
                      <FileText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">{msg.fileAttachment.name}</p>
                      <p className="mt-0.5 text-[10px] opacity-80">
                        {formatBytes(msg.fileAttachment.size)} • Tap to open
                      </p>
                    </div>
                    <Download className="h-4 w-4 shrink-0 opacity-80" />
                  </a>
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
                        alt="Photo attachment"
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewerImageUrl(msg.imageUrl ?? null);
                          setViewerZoom(false);
                        }}
                        className="mb-1 max-h-64 w-full cursor-zoom-in rounded-xl object-contain bg-black/5"
                      />
                    )}
                    {msg.videoUrl && !undecryptable && (
                      <video
                        src={msg.videoUrl}
                        controls
                        playsInline
                        preload="metadata"
                        onClick={(e) => e.stopPropagation()}
                        className="mb-1 max-h-64 w-full rounded-xl bg-black"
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
                  {msg.e2eeState === 'encrypted' && (
                    <Lock className="h-2.5 w-2.5 text-[#0EA5A4]" />
                  )}
                  <span>{msg.timestamp}</span>
                  {isMe && (() => {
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
                    return <Check className="h-3.5 w-3.5 text-slate-400" />;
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

      {/* Composer with Attachment Paperclip & Real Voice Recorder */}
      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 border-t border-slate-200/70 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900"
      >
        {recording ? (
          <>
            <button
              type="button"
              onClick={cancelRecording}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-rose-500 dark:bg-slate-800"
              aria-label="Cancel voice note"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <div className="flex flex-1 items-center gap-2 rounded-full bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-live-dot" />
              <span>Recording… 0:{String(recordSec).padStart(2, '0')}</span>
            </div>
            <button
              type="button"
              onClick={stopAndSendRecording}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0EA5A4] text-white shadow-xs"
              aria-label="Send voice note"
            >
              <Send className="h-4 w-4" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setAttachSheetOpen(true)}
              disabled={uploadingPct !== null}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F4F5F7] text-[#1F2937] transition hover:bg-slate-200 disabled:opacity-45 dark:bg-slate-800 dark:text-white"
              aria-label="Attach photo, video, or file"
            >
              <Paperclip className="h-4.5 w-4.5" />
            </button>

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
              className="min-w-0 flex-1 rounded-full bg-[#F4F5F7] px-4 py-2.5 text-sm text-[#1F2937] outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-[#0EA5A4]/30 dark:bg-slate-800 dark:text-white"
            />

            {draft.trim() ? (
              <button
                type="submit"
                disabled={sending}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0EA5A4] text-white shadow-xs disabled:opacity-40"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startVoiceRecording()}
                disabled={uploadingPct !== null}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F4F5F7] text-[#1F2937] transition hover:bg-slate-200 disabled:opacity-45 dark:bg-slate-800 dark:text-white"
                aria-label="Record voice note"
              >
                <Mic className="h-4 w-4" />
              </button>
            )}
          </>
        )}
      </form>

      {/* Attachment Sheet */}
      {attachSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs"
          onClick={() => setAttachSheetOpen(false)}
        >
          <div
            className="safe-bottom w-full max-w-md space-y-2 rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#1F2937] dark:text-white">
                Share attachment
              </h3>
              <button
                type="button"
                onClick={() => setAttachSheetOpen(false)}
                className="rounded-full p-1 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                className="flex flex-col items-center gap-2 rounded-2xl bg-[#E6F6F6] p-4 text-[#0D6E68] transition active:scale-95 dark:bg-teal-950/60 dark:text-teal-300"
              >
                <ImageIcon className="h-6 w-6" />
                <span className="text-xs font-bold">Photo / Video</span>
              </button>
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="flex flex-col items-center gap-2 rounded-2xl bg-[#F4F5F7] p-4 text-[#1F2937] transition active:scale-95 dark:bg-slate-800 dark:text-white"
              >
                <FileText className="h-6 w-6 text-[#0EA5A4]" />
                <span className="text-xs font-bold">Document / File</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Photo Viewer with Zoom & Download */}
      {viewerImageUrl && (
        <div
          className="fixed inset-0 z-[85] flex flex-col bg-black/95 text-white animate-fade-in"
          onClick={() => {
            setViewerImageUrl(null);
            setViewerZoom(false);
          }}
        >
          <header
            className="safe-top flex items-center justify-between px-4 py-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setViewerImageUrl(null);
                setViewerZoom(false);
              }}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
              aria-label="Close viewer"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setViewerZoom((z) => !z)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
                aria-label="Toggle zoom"
              >
                {viewerZoom ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
              </button>
              <a
                href={viewerImageUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
                aria-label="Download photo"
              >
                <Download className="h-5 w-5" />
              </a>
            </div>
          </header>
          <div className="flex flex-1 items-center justify-center overflow-auto p-3">
            <img
              src={viewerImageUrl}
              alt="Full photo"
              onClick={(e) => {
                e.stopPropagation();
                setViewerZoom((z) => !z);
              }}
              className={`max-h-full max-w-full object-contain transition-transform duration-200 ${
                viewerZoom ? 'scale-[2]' : 'scale-100'
              }`}
            />
          </div>
        </div>
      )}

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
