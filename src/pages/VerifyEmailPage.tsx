import React, { useEffect, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import {
  CheckCircle2,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { auth } from '../services/firebase';
import { formatFirebaseError } from '../utils/firebaseErrors';

interface VerifyEmailPageProps {
  email: string;
  onVerified: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onToast: (message: string, tone?: 'teal' | 'gold' | 'slate') => void;
}

export const VerifyEmailPage: React.FC<VerifyEmailPageProps> = ({
  email,
  onVerified,
  onSignOut,
  onToast,
}) => {
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const handleCheckVerified = async () => {
    if (!auth?.currentUser) return;
    setChecking(true);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      if (auth.currentUser.emailVerified) {
        onToast('Email verified! Welcome to Morsiv.');
        await onVerified();
      } else {
        onToast('Email not verified yet — tap the link in your inbox first', 'gold');
      }
    } catch (err) {
      onToast(formatFirebaseError(err), 'slate');
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    if (!auth?.currentUser || cooldown > 0) return;
    setResending(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setCooldown(60);
      onToast('Verification email sent! Check your Inbox and Spam folder.');
    } catch (err) {
      onToast(formatFirebaseError(err), 'slate');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="safe-top safe-bottom flex min-h-[100dvh] w-full flex-col justify-between bg-gradient-to-b from-[#FBF8F3] via-white to-[#F4F5F7] px-5 py-8 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <div className="pt-4 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F6F6] px-3 py-1 text-xs font-bold text-[#0EA5A4] dark:bg-teal-950 dark:text-teal-300">
          Security Check
        </span>
      </div>

      <div className="my-6 rounded-[28px] border border-slate-200/80 bg-white p-6 text-center shadow-[0_16px_42px_-16px_rgba(31,41,55,0.16)] dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950/70 dark:text-teal-300">
          <MailCheck className="h-8 w-8" />
        </div>

        <h1 className="mt-4 text-xl font-extrabold text-[#1F2937] dark:text-white">
          Verify your email address
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Check your <strong className="text-[#1F2937] dark:text-white">Inbox</strong> and{' '}
          <strong className="text-[#1F2937] dark:text-white">Spam/Junk folder</strong> for the
          verification link from {APP_NAME}.
        </p>

        <div className="mt-4 rounded-2xl bg-[#FBF8F3] px-3.5 py-2.5 text-sm font-bold text-[#0EA5A4] break-all dark:bg-slate-800 dark:text-teal-300">
          {email || 'Your email address'}
        </div>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            disabled={checking}
            onClick={handleCheckVerified}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-60"
          >
            {checking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            I&apos;ve Verified — Continue
          </button>

          <button
            type="button"
            disabled={resending || cooldown > 0}
            onClick={handleResend}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F4F5F7] py-3 text-sm font-bold text-[#1F2937] transition hover:bg-slate-200 disabled:opacity-55 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
          >
            {resending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {cooldown > 0
              ? `Resend Verification Email (${cooldown}s)`
              : 'Resend Verification Email'}
          </button>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out / Use Different Email
          </button>
        </div>
      </div>

      <p className="text-center text-[11px] text-slate-400">
        Your email stays private and is never shown to other {APP_NAME} users.
      </p>
    </div>
  );
};
