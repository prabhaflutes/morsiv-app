import React, { useState } from 'react';
import { KeyRound, Loader2, Lock, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { saveE2eePinBackup } from '../../services/e2eeService';
import { formatFirebaseError } from '../../utils/firebaseErrors';

export const E2eeBackupModal: React.FC = () => {
  const {
    state,
    e2eeBackupModalOpen,
    e2eeBackupMode,
    e2eeIdentity,
    closeE2eeBackupModal,
    restoreE2eeWithPin,
    resetE2eeKeypair,
    showToast,
  } = useApp();

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  if (!e2eeBackupModalOpen || !state.currentUser) return null;

  const isRestore = e2eeBackupMode === 'restore';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = pin.trim();
    if (clean.length < 4) {
      setError('Please enter a PIN with at least 4 digits or characters.');
      return;
    }
    if (!isRestore && clean !== confirmPin.trim()) {
      setError('PINs do not match.');
      return;
    }
    setBusy(true);
    try {
      if (isRestore) {
        await restoreE2eeWithPin(clean);
      } else {
        await saveE2eePinBackup(state.currentUser!.id, clean);
        showToast('Encrypted chat backup saved!');
        closeE2eeBackupModal();
      }
      setPin('');
      setConfirmPin('');
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetKey = async () => {
    setBusy(true);
    setError(null);
    try {
      await resetE2eeKeypair();
      setShowResetConfirm(false);
      closeE2eeBackupModal();
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm animate-fade-in"
      onClick={closeE2eeBackupModal}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl animate-slide-up dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950">
              <KeyRound className="h-4 w-4" />
            </span>
            <h2 className="text-base font-extrabold text-[#1F2937] dark:text-white">
              {isRestore ? 'Restore Encrypted Chats' : 'Encrypted Chat Backup'}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeE2eeBackupModal}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close backup modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {isRestore
            ? 'Enter your backup PIN to unlock your end-to-end encrypted chat key on this device. Morsiv never stores your PIN.'
            : 'Protect your private encryption key with a PIN (PBKDF2 SHA-256 + AES-256-GCM) so you can restore E2EE chats on a new phone.'}
        </p>

        {e2eeIdentity && !isRestore && (
          <div className="mb-3 flex items-center gap-2 rounded-2xl bg-[#F4F5F7] px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#0EA5A4]" />
            <span className="truncate font-mono">Key ID: {e2eeIdentity.keyFingerprint}</span>
          </div>
        )}

        {error && (
          <div className="mb-3 rounded-2xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </div>
        )}

        {!showResetConfirm ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                {isRestore ? 'Enter Backup PIN' : 'Create Backup PIN'}
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Min 4 digits or characters"
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-4 py-3 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {!isRestore && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Confirm Backup PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="Re-enter PIN"
                  className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-4 py-3 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              {isRestore ? 'Unlock Key' : 'Save Encrypted Backup'}
            </button>

            {isRestore && (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-2xl py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Forgot PIN? Reset Key
              </button>
            )}
          </form>
        ) : (
          <div className="space-y-3 rounded-2xl bg-rose-50 p-3.5 dark:bg-rose-950/50">
            <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
              Resetting generates a fresh encryption key. Previous encrypted messages won&apos;t be readable, but new chats will work right away.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 rounded-xl bg-white py-2 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleResetKey}
                className="flex-1 rounded-xl bg-rose-600 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy ? 'Resetting...' : 'Reset Key'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
