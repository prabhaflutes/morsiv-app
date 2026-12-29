import React, { useState } from 'react';
import { Check, Copy, LogOut, Settings, Sparkles, X } from 'lucide-react';
import { APP_NAME, APP_TAGLINE, buildShareLink } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';
import { QRVisual } from '../QRVisual';

interface IdCardModalProps {
  open: boolean;
  onClose: () => void;
}

export const IdCardModal: React.FC<IdCardModalProps> = ({ open, onClose }) => {
  const { state, showToast, signOut, setOverlayView } = useApp();
  const [copied, setCopied] = useState(false);
  const user = state.currentUser;

  if (!open || !user) return null;

  const idText = `@${user.username} • #${user.numericId}`;
  const shareUrl = buildShareLink(`/u/${user.username}-${user.numericId}`);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(idText);
    } catch {
      // Fallback ignored in restricted WebView
    }
    setCopied(true);
    showToast(`Copied ${idText}`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSignOut = async () => {
    onClose();
    await signOut();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] rounded-3xl bg-white p-6 shadow-2xl animate-slide-up dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-[#1F2937] dark:text-white">
              My {APP_NAME} ID Card
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            aria-label="Close ID card"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-slate-100 bg-[#FBF8F3] px-5 py-6 text-center dark:border-slate-800 dark:bg-slate-800/70">
          <Avatar
            initial={user.initial}
            bg={user.avatarBg}
            ink={user.avatarInk}
            photoUrl={user.photoUrl}
            size="lg"
            online
          />
          <h3 className="mt-3 text-lg font-extrabold text-[#1F2937] dark:text-white">
            {user.name}
          </h3>
          <p className="mt-0.5 text-sm font-semibold text-[#0EA5A4]">{idText}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Share your @username or #ID to connect
          </p>

          <div className="my-5">
            <QRVisual seed={`${user.username}:${user.numericId}`} size={136} />
          </div>

          <p className="text-[11px] font-medium text-slate-400">{shareUrl}</p>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] px-4 py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.98]"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'ID Copied!' : 'Copy ID'}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              setOverlayView('settings');
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#F4F5F7] px-3.5 py-3 text-sm font-bold text-[#1F2937] transition hover:bg-slate-200 dark:bg-slate-800 dark:text-white"
            aria-label="Open Settings"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#F4F5F7] px-3.5 py-3 text-sm font-bold text-[#1F2937] transition hover:bg-slate-200 dark:bg-slate-800 dark:text-white"
            aria-label="Sign Out"
            title="Sign Out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-center text-[11px] text-slate-400">{APP_TAGLINE}</p>
      </div>
    </div>
  );
};
