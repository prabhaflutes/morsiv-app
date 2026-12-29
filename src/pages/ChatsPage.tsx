import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCheck,
  Phone,
  QrCode,
  Search,
  Video,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { useApp } from '../context/AppContext';
import type { ChatFolder, ChatThread } from '../types';
import { Avatar } from '../components/Avatar';
import { IdCardModal } from '../components/modals/IdCardModal';

const FOLDERS: ChatFolder[] = ['All', 'Friends', 'Groups', 'Calls', 'Requests'];

export const ChatsPage: React.FC = () => {
  const {
    state,
    setActiveChatId,
    setActiveTab,
    startCall,
    acceptRequest,
  } = useApp();
  const [folder, setFolder] = useState<ChatFolder>('All');
  const [query, setQuery] = useState('');
  const [showIdCard, setShowIdCard] = useState(false);

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.chats.filter((chat) => {
      if (folder === 'Friends' && chat.folder !== 'Friends') return false;
      if (folder === 'Groups' && chat.folder !== 'Groups') return false;
      if (folder === 'Requests' && chat.folder !== 'Requests') return false;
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
          (u) => chat.memberIds.includes(u.id) && u.numericId.includes(q.replace('#', ''))
        )
      );
    });
  }, [state.chats, state.users, folder, query]);

  const handleQuickCall = (chat: ChatThread, mode: 'voice' | 'video', e: React.MouseEvent) => {
    e.stopPropagation();
    startCall({
      chatId: chat.id,
      name: chat.name,
      handle: chat.handle,
      initial: chat.initial,
      avatarBg: chat.avatarBg,
      avatarInk: chat.avatarInk,
      mode,
      memberCount: chat.memberIds.length,
    });
  };

  return (
    <div className="flex min-h-full flex-col bg-white pb-24">
      {/* Header matching reference screen 1 */}
      <header className="flex items-center justify-between px-5 pt-5 pb-3.5">
        <h1 className="text-[28px] font-extrabold tracking-tight text-[#1F2937]">{APP_NAME}</h1>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              startCall({
                name: 'Room 12 Trio',
                handle: '@room12',
                initial: 'R',
                avatarBg: '#DCE8FF',
                avatarInk: '#1E3A5F',
                mode: 'video',
                memberCount: 3,
              })
            }
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#1F2937] transition hover:bg-[#F4F5F7]"
            aria-label="Start quick video call"
          >
            <Video className="h-[22px] w-[22px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={() =>
              startCall({
                name: 'Priya',
                handle: '@priya.k',
                initial: 'P',
                avatarBg: '#FCE1E8',
                avatarInk: '#7D2F45',
                mode: 'voice',
                memberCount: 2,
              })
            }
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#1F2937] transition hover:bg-[#F4F5F7]"
            aria-label="Start quick voice call"
          >
            <Phone className="h-[20px] w-[20px]" strokeWidth={1.85} />
          </button>
        </div>
      </header>

      {/* Search bar + QR ID card trigger */}
      <div className="px-4">
        <div className="flex items-center gap-2.5 rounded-full bg-[#F4F5F7] px-4 py-3">
          <Search className="h-[18px] w-[18px] shrink-0 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by Name, @username, or #ID"
            className="w-full bg-transparent text-[14px] text-[#1F2937] placeholder:text-slate-400 outline-none"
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
          const reqCount =
            item === 'Requests'
              ? state.chats.filter((c) => c.folder === 'Requests').length
              : 0;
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

      {/* Chat List */}
      <div className="mt-1 flex-1 divide-y divide-slate-100">
        {filteredChats.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-bold text-[#1F2937]">No chats found on {APP_NAME}</p>
            <p className="mt-1 text-xs text-slate-400">
              Try searching a friend by @username or 6-digit #ID in Search.
            </p>
          </div>
        ) : (
          filteredChats.map((chat) => {
            const firstFriendId = chat.memberIds.find((id) => id !== 'me');
            return (
              <div
                key={chat.id}
                role="button"
                tabIndex={0}
                onClick={() => setActiveChatId(chat.id)}
                onKeyDown={(e) => e.key === 'Enter' && setActiveChatId(chat.id)}
                className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-[#F4F5F7]/65 active:bg-[#F4F5F7]"
              >
                <Avatar
                  initial={chat.initial}
                  bg={chat.avatarBg}
                  ink={chat.avatarInk}
                  size="md"
                  online={chat.online}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="truncate text-[16px] font-bold text-[#1F2937]">
                      {chat.name}
                    </span>
                    <span className="shrink-0 text-[13px] font-medium text-slate-500">
                      {chat.handle}
                    </span>
                  </div>

                  {/* Row badges matching reference screen 1 */}
                  {chat.coScrolling || chat.activeCallCount ? (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {chat.coScrolling && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('feed');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F6F6] px-2.5 py-1 text-[11px] font-bold text-[#0B8786] transition hover:bg-[#d2efef]"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-[#0EA5A4]" />
                          Co-Scrolling — Join
                        </button>
                      )}
                      {chat.activeCallCount && (
                        <button
                          type="button"
                          onClick={(e) => handleQuickCall(chat, 'voice', e)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#E6F6F6] px-2.5 py-1 text-[11px] font-bold text-[#0B8786] transition hover:bg-[#d2efef]"
                        >
                          <Phone className="h-3 w-3 fill-current" />
                          Join Call ({chat.activeCallCount})
                        </button>
                      )}
                    </div>
                  ) : chat.previewType === 'synced' && chat.syncedLabel ? (
                    <div className="mt-1 flex items-center gap-1.5 text-[13px] text-slate-600">
                      <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <span className="truncate">{chat.syncedLabel}</span>
                    </div>
                  ) : chat.previewType === 'missed_video' ? (
                    <p className="mt-1 truncate text-[13px] font-medium text-red-600">
                      {chat.previewText}
                    </p>
                  ) : chat.previewType === 'shared_shelf' ? (
                    <div className="mt-1 flex items-center gap-1 text-[13px] text-slate-600">
                      <CheckCheck className="h-4 w-4 shrink-0 text-[#0EA5A4]" />
                      <span className="truncate">{chat.previewText}</span>
                    </div>
                  ) : chat.previewType === 'request' && firstFriendId ? (
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="truncate text-[12px] text-slate-500">{chat.previewText}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          acceptRequest(chat.id, firstFriendId);
                        }}
                        className="shrink-0 rounded-full bg-[#0EA5A4] px-3 py-1 text-[11px] font-bold text-white"
                      >
                        Accept
                      </button>
                    </div>
                  ) : (
                    <div className="mt-1 flex items-center gap-1 text-[13px] text-slate-500">
                      {chat.isRead && <CheckCheck className="h-3.5 w-3.5 shrink-0 text-[#0EA5A4]" />}
                      <span className="truncate">{chat.previewText}</span>
                    </div>
                  )}
                </div>

                {/* Right call action icon */}
                {chat.previewType === 'missed_video' ? (
                  <button
                    type="button"
                    onClick={(e) => handleQuickCall(chat, 'video', e)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-red-600 hover:bg-red-50"
                    aria-label={`Video call ${chat.name}`}
                  >
                    <Video className="h-5 w-5" />
                  </button>
                ) : chat.previewType === 'synced' ? (
                  <button
                    type="button"
                    onClick={(e) => handleQuickCall(chat, 'voice', e)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0EA5A4] hover:bg-[#E6F6F6]"
                    aria-label={`Voice call ${chat.name}`}
                  >
                    <Phone className="h-[18px] w-[18px]" />
                  </button>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      <IdCardModal open={showIdCard} onClose={() => setShowIdCard(false)} />
    </div>
  );
};
