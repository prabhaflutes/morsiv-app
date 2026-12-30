import React, { useState } from 'react';
import { Check, Link2, Send, X } from 'lucide-react';
import { buildLibraryShareLink } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import type { SharedLibraryCard } from '../../types';
import { Avatar } from '../Avatar';

interface ShareModalProps {
  card: SharedLibraryCard | null;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ card, onClose }) => {
  const { state, shareCardToChat, showToast } = useApp();
  const [copied, setCopied] = useState(false);

  if (!card) return null;

  const shareUrl =
    card.kind === 'room'
      ? `https://morsiv-app.vercel.app/?share=room:${card.ownerUid ?? ''}:${card.id}`
      : buildLibraryShareLink(card.kind, card.id, card.shelfId);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Ignore in sandbox
    }
    setCopied(true);
    showToast('Deep share link copied');
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#1F2937]">
            Share {card.kind === 'shelf' ? 'Shelf' : 'Item'}
          </h2>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Rich preview */}
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-slate-100 bg-[#FBF8F3] p-2.5">
          {card.thumbnail ? (
            <img src={card.thumbnail} alt={card.title} className="h-14 w-14 rounded-xl object-cover" />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#E6F6F6] text-xs font-bold text-[#0EA5A4]">
              {card.kind === 'shelf' ? 'SHELF' : 'BOOK'}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-[#1F2937]">{card.title}</p>
            <p className="truncate text-xs text-slate-500">{card.subtitle}</p>
          </div>
        </div>

        <p className="mb-2 text-xs font-bold text-slate-500">Send to chat</p>
        {state.chats.length === 0 ? (
          <p className="rounded-2xl bg-[#F4F5F7] px-3 py-4 text-center text-xs text-slate-500">
            No chats yet — copy the link below or add friends from Search.
          </p>
        ) : (
          <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
            {state.chats.map((chat) => (
              <div
                key={chat.id}
                className="flex items-center justify-between rounded-2xl bg-[#F4F5F7] px-3 py-2"
              >
                <div className="flex items-center gap-2.5">
                  <Avatar
                    initial={chat.initial}
                    bg={chat.avatarBg}
                    ink={chat.avatarInk}
                    photoUrl={chat.photoUrl}
                    size="sm"
                    online={chat.online}
                  />
                  <div>
                    <p className="text-xs font-bold text-[#1F2937]">{chat.name}</p>
                    <p className="text-[11px] text-slate-500">{chat.handle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    shareCardToChat(chat.id, card);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#0EA5A4] px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Send className="h-3 w-3" />
                  Send
                </button>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleCopy}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-[#1F2937] hover:bg-[#F4F5F7]"
        >
          {copied ? <Check className="h-4 w-4 text-[#0EA5A4]" /> : <Link2 className="h-4 w-4" />}
          {copied ? 'Copied Share Link!' : 'Copy deep link'}
        </button>
        <p className="mt-1.5 truncate text-center text-[10px] text-slate-400">
          {shareUrl.replace('https://', '')}
        </p>
      </div>
    </div>
  );
};
