import React, { useState } from 'react';
import { Check, Copy, Loader2, LogOut, Sparkles, Trash2, X } from 'lucide-react';
import { APP_NAME, APP_TAGLINE, buildShareLink } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';
import { QRVisual } from '../QRVisual';

interface IdCardModalProps {
  open: boolean;
  onClose: () => void;
}

export const IdCardModal: React.FC<IdCardModalProps> = ({ open, onClose }) => {
  const { state, showToast, signOut, deleteAccount } = useApp();
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const user = state.currentUser;

  if (!open || !user) return null;

  const idText = `@${user.username} • #${user.numericId}`;
  const shareUrl = buildShareLink(`/u/${user.username}-${user.numericId}`);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(idText);
    } catch {
      // Fallback ignored in sandbox
    }
    setCopied(true);
    showToast(`Copied ${idText}`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSignOut = async () => {
    setConfirmDelete(false);
    onClose();
    await signOut();
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      setConfirmDelete(false);
      onClose();
    } catch {
      // Toast already surfaced by AppContext
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm animate-fade-in"
      onClick={() => {
        setConfirmDelete(false);
        onClose();
      }}
    >
      <div
        className="w-full max-w-[360px] rounded-3xl bg-white p-6 shadow-2xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#E6F6F6] text-[#0EA5A4]">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-[#1F2937]">My {APP_NAME} ID Card</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              onClose();
            }}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close ID card"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-slate-100 bg-[#FBF8F3] px-5 py-6 text-center">
          <Avatar
            initial={user.initial}
            bg={user.avatarBg}
            ink={user.avatarInk}
            photoUrl={user.photoUrl}
            size="lg"
            online
          />
          <h3 className="mt-3 text-lg font-extrabold text-[#1F2937]">{user.name}</h3>
          <p className="mt-0.5 text-sm font-semibold text-[#0EA5A4]">{idText}</p>
          <p className="mt-1 text-xs text-slate-500">Zero phone numbers needed to connect</p>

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
            onClick={handleSignOut}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-[#1F2937] transition hover:bg-slate-200"
            aria-label="Sign Out"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>

        {/* Google Play Mandatory Delete Account Flow */}
        <div className="mt-3 border-t border-slate-100 pt-3">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Account
            </button>
          ) : (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-center">
              <p className="text-xs font-bold text-rose-800">
                Permanently delete @{user.username}?
              </p>
              <p className="mt-0.5 text-[11px] text-rose-700">
                Removes your public profile, reserved @username, and sign-in account immediately.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 rounded-xl bg-white py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteAccount}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-rose-600 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirm Delete
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="mt-2.5 text-center text-[11px] text-slate-400">{APP_TAGLINE}</p>
      </div>
    </div>
  );
};
