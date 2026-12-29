import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  Edit3,
  MapPin,
  QrCode,
  Settings,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { IdCardModal } from '../components/modals/IdCardModal';
import { computeAgeFromDob } from '../utils/username';

export const ProfilePage: React.FC = () => {
  const { state, settings, setOverlayView, showToast } = useApp();
  const [copied, setCopied] = useState(false);
  const [showIdCard, setShowIdCard] = useState(false);

  const user = state.currentUser;
  if (!user) return null;

  const friendsCount = state.users.filter((u) => u.isFriend).length;
  const shelvesCount = state.myShelves.length;
  const postsCount = state.feedPosts.filter((p) => p.authorId === user.id).length;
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

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-5 no-scrollbar">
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
                {shelvesCount}
              </p>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Shelves
              </p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#1F2937] dark:text-white">{postsCount}</p>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Posts</p>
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
              Share ID
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOverlayView('settings')}
          className="mt-4 flex w-full items-center justify-between rounded-3xl border border-slate-200/70 bg-white px-4 py-3.5 text-left shadow-xs transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/80"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950/70">
              <Settings className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#1F2937] dark:text-white">
                {APP_NAME} Settings
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Privacy, Theme, Notifications, Security &amp; Account
              </p>
            </div>
          </div>
        </button>
      </div>

      <IdCardModal open={showIdCard} onClose={() => setShowIdCard(false)} />
    </div>
  );
};
