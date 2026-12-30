import React, { useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Download,
  HelpCircle,
  KeyRound,
  Library,
  Loader2,
  LogOut,
  Palette,
  PhoneCall,
  Shield,
  Trash2,
  User,
  UserX,
  X,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { useApp } from '../context/AppContext';
import { auth } from '../services/firebase';
import { openAndroidCallSettings } from '../services/callAudioService';
import { getPushDiagnostics } from '../services/pushService';
import type {
  CoScrollInvitePermission,
  LibraryViewMode,
  RequestPermission,
  TextSizePreference,
  ThemePreference,
  UserSettings,
  Visibility,
  WhoCanFindMe,
} from '../types';
import { formatFirebaseError } from '../utils/firebaseErrors';
import { maskEmail } from '../utils/username';

type LegalSheet = 'none' | 'privacy' | 'terms' | 'about';

const ToggleRow: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, description, checked, disabled, onChange }) => (
  <div className={`flex items-center justify-between gap-3 py-2.5 ${disabled ? 'opacity-50' : ''}`}>
    <div className="min-w-0">
      <p className="text-[13px] font-bold text-[#1F2937] dark:text-white">{label}</p>
      {description && (
        <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          {description}
        </p>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${
        checked ? 'bg-[#0EA5A4]' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

export const SettingsPage: React.FC = () => {
  const {
    state,
    firebaseUser,
    settings,
    updateSettings,
    unblockUser,
    clearLocalCache,
    setOverlayView,
    openE2eeBackupModal,
    signOut,
    deleteAccount,
    showToast,
  } = useApp();

  const [legalSheet, setLegalSheet] = useState<LegalSheet>('none');
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTyped, setDeleteTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  const user = state.currentUser;
  if (!user) return null;

  const providerIds = firebaseUser?.providerData.map((p) => p.providerId) ?? [];
  const signInMethod = providerIds.includes('google.com')
    ? 'Google Account'
    : 'Email & Password';

  const blockedProfiles = (user.blockedUserIds ?? []).map((id) => ({
    id,
    user: state.users.find((u) => u.id === id),
  }));

  const patch = (updater: (cur: UserSettings) => UserSettings) => {
    void updateSettings(updater(settings));
  };

  const handleResetPassword = async () => {
    if (!auth || !firebaseUser?.email) {
      showToast('No email address available on this sign-in method.', 'slate');
      return;
    }
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, firebaseUser.email);
      showToast('Password reset link sent to your email!');
    } catch (err) {
      showToast(formatFirebaseError(err), 'slate');
    } finally {
      setSendingReset(false);
    }
  };

  const handleExportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: APP_NAME,
      profile: {
        name: user.name,
        username: user.username,
        numericId: user.numericId,
        bio: user.bio,
        city: user.city,
        dob: user.dob,
      },
      settings,
      shelves: state.myShelves,
      syncGroups: state.syncGroups.map((g) => ({
        id: g.id,
        name: g.name,
        duration: g.duration,
        permission: g.permission,
        memberCount: g.memberIds.length,
      })),
      posts: state.feedPosts.filter((p) => p.authorId === user.id),
    };
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `morsiv-data-${user.username}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported your data as JSON');
    } catch {
      showToast('Could not trigger file download on this device', 'slate');
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteTyped.trim().toUpperCase() !== 'DELETE') return;
    setDeleting(true);
    try {
      await deleteAccount();
      setShowDeleteModal(false);
    } catch {
      // Toast already surfaced by AppContext (incl. requires-recent-login)
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="safe-top safe-bottom fixed inset-0 z-40 mx-auto flex max-w-md flex-col bg-[#F4F5F7] dark:bg-slate-950">
      <header className="flex items-center justify-between border-b border-slate-200/80 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setOverlayView('profile')}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#1F2937] hover:bg-[#F4F5F7] dark:text-white dark:hover:bg-slate-800"
          aria-label="Back to Profile"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-[16px] font-extrabold text-[#1F2937] dark:text-white">Settings</h1>
        <div className="w-9" />
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 no-scrollbar">
        {/* 1. Account & Security */}
        <section className="rounded-3xl bg-white p-4 shadow-xs dark:bg-slate-900">
          <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0EA5A4]">
            <User className="h-3.5 w-3.5" />
            Account &amp; Security
          </div>

          <button
            type="button"
            onClick={() => setOverlayView('editProfile')}
            className="flex w-full items-center justify-between border-b border-slate-100 py-3 text-left dark:border-slate-800"
          >
            <div>
              <p className="text-[13px] font-bold text-[#1F2937] dark:text-white">Edit Profile</p>
              <p className="text-[11px] text-slate-500">@{user.username} • #{user.numericId}</p>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <div className="border-b border-slate-100 py-3 dark:border-slate-800">
            <p className="text-[13px] font-bold text-[#1F2937] dark:text-white">Sign-In Method</p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {signInMethod} • {maskEmail(firebaseUser?.email)}
            </p>
          </div>

          {providerIds.includes('password') && (
            <button
              type="button"
              disabled={sendingReset}
              onClick={handleResetPassword}
              className="flex w-full items-center justify-between border-b border-slate-100 py-3 text-left dark:border-slate-800"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#0EA5A4]" />
                <div>
                  <p className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                    Change Password
                  </p>
                  <p className="text-[11px] text-slate-500">Sends reset link to your email</p>
                </div>
              </div>
              {sendingReset ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#0EA5A4]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-400" />
              )}
            </button>
          )}

          {/* Blocked Users */}
          <div className="border-b border-slate-100 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <UserX className="h-4 w-4 text-slate-500" />
              <p className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                Blocked Users ({blockedProfiles.length})
              </p>
            </div>
            {blockedProfiles.length === 0 ? (
              <p className="mt-1 text-[11px] text-slate-400">No blocked users.</p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {blockedProfiles.map(({ id, user: bu }) => (
                  <div
                    key={id}
                    className="flex items-center justify-between rounded-xl bg-[#F4F5F7] px-3 py-2 dark:bg-slate-800"
                  >
                    <span className="text-xs font-semibold text-[#1F2937] dark:text-white">
                      {bu ? `${bu.name} (@${bu.username})` : id}
                    </span>
                    <button
                      type="button"
                      onClick={() => void unblockUser(id)}
                      className="text-xs font-bold text-[#0EA5A4]"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => openE2eeBackupModal('setup')}
            className="flex w-full items-center justify-between border-b border-slate-100 py-3 text-left dark:border-slate-800"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#0EA5A4]" />
              <div>
                <p className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                  Encrypted Chat Backup
                </p>
                <p className="text-[11px] text-slate-500">
                  Back up your E2EE key with a PIN
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={handleExportData}
            className="flex w-full items-center justify-between border-b border-slate-100 py-3 text-left dark:border-slate-800"
          >
            <div className="flex items-center gap-2">
              <Download className="h-4 w-4 text-[#0EA5A4]" />
              <p className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                Export My Data (JSON)
              </p>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            id="btn-settings-delete-account"
            type="button"
            onClick={() => {
              setDeleteTyped('');
              setShowDeleteModal(true);
            }}
            className="mt-2 flex w-full items-center justify-between rounded-2xl bg-rose-50 px-3 py-3 text-left dark:bg-rose-950/40"
          >
            <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <Trash2 className="h-4 w-4" />
              <div>
                <p className="text-[13px] font-extrabold">Delete Account</p>
                <p className="text-[10.5px] opacity-85">Danger Zone • Permanent removal</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-rose-500" />
          </button>
        </section>

        {/* 2. Privacy & Safety */}
        <section className="rounded-3xl bg-white p-4 shadow-xs dark:bg-slate-900">
          <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0EA5A4]">
            <Shield className="h-3.5 w-3.5" />
            Privacy &amp; Safety
          </div>

          <div className="space-y-3 divide-y divide-slate-100 dark:divide-slate-800">
            <ToggleRow
              label="Private Account"
              description="Public profiles can be messaged directly by anyone. Private profiles require your approval before someone can message you or view private content."
              checked={settings.privacy.isPrivateProfile}
              onChange={(val) =>
                patch((c) => ({
                  ...c,
                  privacy: { ...c.privacy, isPrivateProfile: val },
                }))
              }
            />

            <div className="flex items-center justify-between gap-2 pt-2.5 pb-1">
              <span className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                Who can find me
              </span>
              <select
                value={settings.privacy.whoCanFindMe}
                onChange={(e) =>
                  patch((c) => ({
                    ...c,
                    privacy: { ...c.privacy, whoCanFindMe: e.target.value as WhoCanFindMe },
                  }))
                }
                className="rounded-xl bg-[#F4F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#1F2937] outline-none dark:bg-slate-800 dark:text-white"
              >
                <option value="everyone">Everyone</option>
                <option value="id_only">#ID Only</option>
                <option value="friends">Friends</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 pb-1">
              <span className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                Friend Requests
              </span>
              <select
                value={settings.privacy.friendRequests}
                onChange={(e) =>
                  patch((c) => ({
                    ...c,
                    privacy: { ...c.privacy, friendRequests: e.target.value as RequestPermission },
                  }))
                }
                className="rounded-xl bg-[#F4F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#1F2937] outline-none dark:bg-slate-800 dark:text-white"
              >
                <option value="everyone">Everyone</option>
                <option value="nobody">Nobody</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 pb-1">
              <span className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                Co-Scroll Invites
              </span>
              <select
                value={settings.privacy.coScrollInvites}
                onChange={(e) =>
                  patch((c) => ({
                    ...c,
                    privacy: {
                      ...c.privacy,
                      coScrollInvites: e.target.value as CoScrollInvitePermission,
                    },
                  }))
                }
                className="rounded-xl bg-[#F4F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#1F2937] outline-none dark:bg-slate-800 dark:text-white"
              >
                <option value="everyone">Everyone</option>
                <option value="friends">Friends</option>
                <option value="nobody">Nobody</option>
              </select>
            </div>

            <ToggleRow
              label="Online Status"
              checked={settings.privacy.onlineStatus}
              onChange={(v) =>
                patch((c) => ({ ...c, privacy: { ...c.privacy, onlineStatus: v } }))
              }
            />
            <ToggleRow
              label="Read Receipts"
              checked={settings.privacy.readReceipts}
              onChange={(v) =>
                patch((c) => ({ ...c, privacy: { ...c.privacy, readReceipts: v } }))
              }
            />
            <ToggleRow
              label="Show Age on Profile"
              description="Off by default for your privacy."
              checked={settings.privacy.showAge}
              onChange={(v) => patch((c) => ({ ...c, privacy: { ...c.privacy, showAge: v } }))}
            />

            <div className="flex items-center justify-between gap-2 pt-2.5">
              <span className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                Default Post Visibility
              </span>
              <select
                value={settings.privacy.defaultPostVisibility}
                onChange={(e) =>
                  patch((c) => ({
                    ...c,
                    privacy: {
                      ...c.privacy,
                      defaultPostVisibility: e.target.value as Visibility,
                    },
                  }))
                }
                className="rounded-xl bg-[#F4F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#1F2937] outline-none dark:bg-slate-800 dark:text-white"
              >
                <option value="public">Public</option>
                <option value="private">Private</option>
              </select>
            </div>
          </div>
        </section>

        {/* 3. Library & Co-Scroll */}
        <section className="rounded-3xl bg-white p-4 shadow-xs dark:bg-slate-900">
          <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0EA5A4]">
            <Library className="h-3.5 w-3.5" />
            Library &amp; Co-Scroll
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <span className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                Default View
              </span>
              <select
                value={settings.library.defaultView}
                onChange={(e) =>
                  patch((c) => ({
                    ...c,
                    library: { ...c.library, defaultView: e.target.value as LibraryViewMode },
                  }))
                }
                className="rounded-xl bg-[#F4F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#1F2937] outline-none dark:bg-slate-800 dark:text-white"
              >
                <option value="simple">Simple</option>
                <option value="room">Virtual Room</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                Default Sync Duration
              </span>
              <select
                value={settings.library.defaultSyncDuration}
                onChange={(e) =>
                  patch((c) => ({
                    ...c,
                    library: {
                      ...c.library,
                      defaultSyncDuration: e.target.value as '24 Hours' | '7 Days' | 'Always',
                    },
                  }))
                }
                className="rounded-xl bg-[#F4F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#1F2937] outline-none dark:bg-slate-800 dark:text-white"
              >
                <option value="24 Hours">24 Hours</option>
                <option value="7 Days">7 Days</option>
                <option value="Always">Always</option>
              </select>
            </div>

            <ToggleRow
              label="Private Post Shield"
              description="Automatically hide private posts during Co-Scroll."
              checked={settings.library.privatePostShield}
              onChange={(v) =>
                patch((c) => ({ ...c, library: { ...c.library, privatePostShield: v } }))
              }
            />
          </div>
        </section>

        {/* 4. Notifications */}
        <section className="rounded-3xl bg-white p-4 shadow-xs dark:bg-slate-900">
          <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0EA5A4]">
            <Bell className="h-3.5 w-3.5" />
            Notifications
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <ToggleRow
              label="Enable Notifications"
              checked={settings.notifications.master}
              onChange={(v) =>
                patch((c) => ({ ...c, notifications: { ...c.notifications, master: v } }))
              }
            />
            <ToggleRow
              label="Messages"
              disabled={!settings.notifications.master}
              checked={settings.notifications.messages}
              onChange={(v) =>
                patch((c) => ({ ...c, notifications: { ...c.notifications, messages: v } }))
              }
            />
            <ToggleRow
              label="Friend Requests"
              disabled={!settings.notifications.master}
              checked={settings.notifications.friendRequests}
              onChange={(v) =>
                patch((c) => ({ ...c, notifications: { ...c.notifications, friendRequests: v } }))
              }
            />
            <ToggleRow
              label="Library Sync & Approvals"
              disabled={!settings.notifications.master}
              checked={settings.notifications.librarySync}
              onChange={(v) =>
                patch((c) => ({ ...c, notifications: { ...c.notifications, librarySync: v } }))
              }
            />
            <ToggleRow
              label="Co-Scroll"
              disabled={!settings.notifications.master}
              checked={settings.notifications.coScroll}
              onChange={(v) =>
                patch((c) => ({ ...c, notifications: { ...c.notifications, coScroll: v } }))
              }
            />
            <ToggleRow
              label="Sounds & Haptics"
              disabled={!settings.notifications.master}
              checked={settings.notifications.soundsHaptics}
              onChange={(v) =>
                patch((c) => ({ ...c, notifications: { ...c.notifications, soundsHaptics: v } }))
              }
            />

            <div className="pt-3">
              <div className="flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-[#0EA5A4]" />
                <p className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                  Keep calls reliable in background
                </p>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                Allow full-screen incoming calls and exempt Morsiv from battery restrictions on Android so calls ring even when closed.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void openAndroidCallSettings('fullscreen');
                    showToast('Opening full-screen call settings', 'slate');
                  }}
                  className="rounded-xl bg-[#E6F6F6] px-3 py-1.5 text-[11px] font-bold text-[#0B8786] dark:bg-teal-950/60 dark:text-teal-300"
                >
                  Full-screen Intent
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void openAndroidCallSettings('battery');
                    showToast('Opening battery settings', 'slate');
                  }}
                  className="rounded-xl bg-[#F4F5F7] px-3 py-1.5 text-[11px] font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
                >
                  Battery Optimization
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void openAndroidCallSettings('app');
                    showToast('Opening app info', 'slate');
                  }}
                  className="rounded-xl bg-[#F4F5F7] px-3 py-1.5 text-[11px] font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
                >
                  App Info
                </button>
              </div>
              {(() => {
                const diag = getPushDiagnostics();
                return (
                  <div className="mt-3 flex flex-wrap gap-2 text-[10.5px] font-bold">
                    <span
                      className={`rounded-full px-2.5 py-1 ${
                        diag.hasToken
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      Push Token: {diag.hasToken ? 'Active' : 'Missing'}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 ${
                        diag.serverConfigured
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      Push Server: {diag.serverConfigured ? 'Connected' : 'Not Configured'}
                    </span>
                    {diag.lastError && (
                      <p className="w-full text-[10px] font-medium text-rose-500">
                        {diag.lastError}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </section>

        {/* 5. Appearance & Chat */}
        <section className="rounded-3xl bg-white p-4 shadow-xs dark:bg-slate-900">
          <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0EA5A4]">
            <Palette className="h-3.5 w-3.5" />
            Appearance &amp; Chat
          </div>

          <div className="space-y-3 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="pb-1">
              <p className="mb-2 text-[13px] font-bold text-[#1F2937] dark:text-white">Theme</p>
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#F4F5F7] p-1 dark:bg-slate-800">
                {(['light', 'dark', 'system'] as ThemePreference[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() =>
                      patch((c) => ({ ...c, appearance: { ...c.appearance, theme: t } }))
                    }
                    className={`rounded-xl py-2 text-xs font-bold capitalize transition ${
                      settings.appearance.theme === t
                        ? 'bg-white text-[#0EA5A4] shadow-xs dark:bg-slate-900'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2.5 pb-1">
              <p className="mb-2 text-[13px] font-bold text-[#1F2937] dark:text-white">Text Size</p>
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#F4F5F7] p-1 dark:bg-slate-800">
                {(['small', 'default', 'large'] as TextSizePreference[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() =>
                      patch((c) => ({ ...c, appearance: { ...c.appearance, textSize: sz } }))
                    }
                    className={`rounded-xl py-2 text-xs font-bold capitalize transition ${
                      settings.appearance.textSize === sz
                        ? 'bg-white text-[#0EA5A4] shadow-xs dark:bg-slate-900'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <ToggleRow
              label="Enter Sends Message"
              checked={settings.appearance.enterSendsMessage}
              onChange={(v) =>
                patch((c) => ({ ...c, appearance: { ...c.appearance, enterSendsMessage: v } }))
              }
            />
            <ToggleRow
              label="Data Saver"
              description="Reduce autoplay and heavy media fetching."
              checked={settings.appearance.dataSaver}
              onChange={(v) =>
                patch((c) => ({ ...c, appearance: { ...c.appearance, dataSaver: v } }))
              }
            />

            <button
              type="button"
              onClick={clearLocalCache}
              className="flex w-full items-center justify-between pt-3 text-left"
            >
              <div>
                <p className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                  Clear Local Cache
                </p>
                <p className="text-[11px] text-slate-500">Keeps you signed in</p>
              </div>
              <span className="rounded-full bg-[#F4F5F7] px-3 py-1 text-[11px] font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white">
                Clear
              </span>
            </button>
          </div>
        </section>

        {/* 6. Help & Legal */}
        <section className="rounded-3xl bg-white p-4 shadow-xs dark:bg-slate-900">
          <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0EA5A4]">
            <HelpCircle className="h-3.5 w-3.5" />
            Help &amp; Legal
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {[
              { id: 'privacy' as const, label: 'Privacy Policy' },
              { id: 'terms' as const, label: 'Terms of Service' },
              { id: 'about' as const, label: `About ${APP_NAME} v1.0.0` },
            ].map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setLegalSheet(row.id)}
                className="flex w-full items-center justify-between py-3 text-left"
              >
                <span className="text-[13px] font-bold text-[#1F2937] dark:text-white">
                  {row.label}
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>
            ))}
          </div>
        </section>

        {/* Sign Out */}
        <button
          type="button"
          onClick={() => setShowSignOutConfirm(true)}
          className="flex w-full items-center justify-center gap-2 rounded-3xl bg-white py-3.5 text-sm font-bold text-rose-600 shadow-xs transition hover:bg-rose-50 dark:bg-slate-900 dark:hover:bg-rose-950/30"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>

      {/* Sign Out Confirm Modal */}
      {showSignOutConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setShowSignOutConfirm(false)}
        >
          <div
            className="w-full max-w-xs rounded-3xl bg-white p-5 text-center shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-[#1F2937] dark:text-white">
              Sign out of {APP_NAME}?
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Your shelves, chats, and settings stay safely synced in Firestore.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setShowSignOutConfirm(false)}
                className="flex-1 rounded-2xl bg-[#F4F5F7] py-2.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowSignOutConfirm(false);
                  await signOut();
                }}
                className="flex-1 rounded-2xl bg-rose-600 py-2.5 text-xs font-bold text-white"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Typed DELETE Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          onClick={() => setShowDeleteModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-rose-600">
              Permanently delete @{user.username}?
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              This removes your public profile, frees your @username, and permanently deletes your
              Firebase Authentication account. Type <strong>DELETE</strong> to confirm.
            </p>
            <input
              type="text"
              value={deleteTyped}
              onChange={(e) => setDeleteTyped(e.target.value)}
              placeholder="Type DELETE"
              autoFocus
              className="mt-3 w-full rounded-2xl border border-rose-200 bg-rose-50/50 px-3.5 py-2.5 text-sm font-bold text-rose-700 outline-none focus:border-rose-500 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 rounded-2xl bg-[#F4F5F7] py-2.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting || deleteTyped.trim().toUpperCase() !== 'DELETE'}
                onClick={handleConfirmDelete}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-2xl bg-rose-600 py-2.5 text-xs font-bold text-white disabled:opacity-45"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete Forever
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legal Reader Sheet */}
      {legalSheet !== 'none' && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setLegalSheet('none')}
        >
          <div
            className="safe-bottom max-h-[75vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1F2937] dark:text-white">
                {legalSheet === 'privacy'
                  ? 'Privacy Policy'
                  : legalSheet === 'terms'
                  ? 'Terms of Service'
                  : `About ${APP_NAME}`}
              </h3>
              <button
                type="button"
                onClick={() => setLegalSheet('none')}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {legalSheet === 'privacy' && (
              <div className="space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <p>
                  {APP_NAME} authenticates users strictly via Google Sign-In or Email &amp; Password
                  (with mandatory email verification). Your email address is kept private inside
                  Firebase Auth and is never written to public Firestore documents.
                </p>
                <p>
                  Friends discover you solely by display name, unique @username, or 6-digit #ID.
                  Uploaded avatars (≤70 KB) and post images (≤250 KB) are compressed on your device
                  before storage.
                </p>
                <p>
                  You can export your JSON data or permanently delete your account anytime inside
                  Settings → Account &amp; Security.
                </p>
              </div>
            )}

            {legalSheet === 'terms' && (
              <div className="space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <p>
                  Use {APP_NAME} respectfully. You own the content you curate, share, and upload.
                  Do not post harmful, infringing, or abusive material inside public feeds or Open
                  Libraries.
                </p>
                <p>
                  Open Library owners may moderate or remove contributed items to keep community
                  shelves focused and welcoming.
                </p>
              </div>
            )}

            {legalSheet === 'about' && (
              <div className="space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <p className="text-sm font-extrabold text-[#0EA5A4]">{APP_NAME} v1.0.0</p>
                <p>
                  A modern mobile-first social messaging, live Co-Scroll feed, and Dual-Mode Virtual
                  Library built with React, TypeScript, Tailwind CSS, Firebase, and Capacitor 8.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
