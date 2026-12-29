import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Library,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { APP_NAME, APP_TAGLINE } from '../config/brand';
import { auth, isFirebaseConfigured, missingFirebaseVars } from '../services/firebase';
import { formatFirebaseError } from '../utils/firebaseErrors';
import { validateEmail } from '../utils/username';

type AuthMode = 'options' | 'email';

export const AuthPage: React.FC = () => {
  const [mode, setMode] = useState<AuthMode>('options');
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    if (!auth) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (Capacitor.isNativePlatform()) {
        const result = await FirebaseAuthentication.signInWithGoogle();
        const idToken = result.credential?.idToken;
        if (!idToken) {
          throw new Error(
            'Native Google Sign-In is not configured for this debug build yet. Use Email & Password, or add google-services.json and your SHA-1 fingerprint.'
          );
        }
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
      } else {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await signInWithPopup(auth, provider);
      }
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) return;
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!validateEmail(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (isSignUp && password !== confirmPassword) {
      setError('Passwords do not match. Please double-check and try again.');
      return;
    }

    setBusy(true);
    try {
      if (isSignUp) {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // VerifyEmailPage also lets the user resend cleanly
        }
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      }
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!auth) return;
    const trimmedEmail = email.trim();
    if (!validateEmail(trimmedEmail)) {
      setError('Enter a valid email address above first to receive a password reset link.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setNotice('Password reset email sent! Check your Inbox and Spam/Junk folder.');
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="safe-top safe-bottom flex min-h-[100dvh] w-full flex-col justify-between bg-gradient-to-b from-[#FBF8F3] via-white to-[#F4F5F7] px-5 py-8 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      {/* Top Brand Mark */}
      <div className="pt-4 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#0EA5A4] shadow-[0_12px_28px_-8px_rgba(14,165,164,0.45)]">
          <Library className="h-8 w-8 text-white" strokeWidth={2.2} />
        </div>
        <h1 className="mt-4 text-[32px] font-extrabold tracking-tight text-[#1F2937] dark:text-white">
          {APP_NAME}
        </h1>
        <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">
          {APP_TAGLINE}
        </p>
      </div>

      {/* Center Auth Card */}
      <div className="my-6 rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-[0_16px_42px_-16px_rgba(31,41,55,0.16)] dark:border-slate-800 dark:bg-slate-900">
        {!isFirebaseConfigured && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-left text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">Firebase setup required</p>
                <p className="mt-0.5 leading-relaxed opacity-90">
                  Add your Vite env variables to <code className="font-mono">.env.local</code>,
                  Vercel, or GitHub Secrets to enable real sign-in:
                </p>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 font-mono text-[10.5px]">
                  {missingFirebaseVars.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-3.5 flex items-start gap-2 rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="mb-3.5 flex items-start gap-2 rounded-2xl bg-[#E6F6F6] px-3.5 py-2.5 text-xs font-medium text-[#0B8786] dark:bg-teal-950/60 dark:text-teal-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {mode === 'options' && (
          <div className="space-y-3">
            <h2 className="text-center text-base font-extrabold text-[#1F2937] dark:text-white">
              Sign in or create your space
            </h2>

            <button
              type="button"
              disabled={busy || !isFirebaseConfigured}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-[#1F2937] shadow-xs transition hover:bg-[#F4F5F7] active:scale-[0.98] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#0EA5A4]" />
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.74 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.54-1.14 2.84-2.4 3.71v3.08h3.88c2.27-2.09 3.66-5.17 3.66-9.03z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.08c-1.1.74-2.51 1.18-4.23 1.18-3.26 0-6.02-2.2-7.01-5.16H1.01v3.18A11.99 11.99 0 0 0 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M4.99 13.98A7.18 7.18 0 0 1 4.61 12c0-.69.13-1.36.38-1.98V6.84H1.01A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.01 5.16l3.98-3.18z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.86c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.31 0 3.25 2.69 1.01 6.84l3.98 3.18C5.98 7.06 8.74 4.86 12 4.86z"
                  />
                </svg>
              )}
              Continue with Google
            </button>

            <button
              type="button"
              disabled={busy || !isFirebaseConfigured}
              onClick={() => {
                setMode('email');
                setError(null);
                setNotice(null);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#0B8786] active:scale-[0.98] disabled:opacity-50"
            >
              <Mail className="h-4 w-4" />
              Continue with Email &amp; Password
            </button>
          </div>
        )}

        {mode === 'email' && (
          <form onSubmit={handleEmailSubmit} className="space-y-3" noValidate>
            <div className="mb-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('options');
                  setError(null);
                  setNotice(null);
                }}
                className="rounded-full p-1 text-slate-500 hover:bg-[#F4F5F7] dark:hover:bg-slate-800"
                aria-label="Back to sign-in methods"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h2 className="text-sm font-extrabold text-[#1F2937] dark:text-white">
                {isSignUp ? 'Create Account' : 'Sign In with Email'}
              </h2>
            </div>

            <div className="grid grid-cols-2 rounded-full bg-[#F4F5F7] p-1 text-xs font-bold dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsSignUp(false);
                  setError(null);
                  setNotice(null);
                }}
                className={`rounded-full py-1.5 transition ${
                  !isSignUp
                    ? 'bg-white text-[#0EA5A4] shadow-xs dark:bg-slate-900'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSignUp(true);
                  setError(null);
                  setNotice(null);
                }}
                className={`rounded-full py-1.5 transition ${
                  isSignUp
                    ? 'bg-white text-[#0EA5A4] shadow-xs dark:bg-slate-900'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Create Account
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Email address
              </label>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Password
              </label>
              <div className="flex items-center rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 focus-within:border-[#0EA5A4] focus-within:bg-white dark:border-slate-700 dark:bg-slate-800 dark:focus-within:bg-slate-800">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full bg-transparent py-2.5 text-sm text-[#1F2937] outline-none dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="ml-2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {isSignUp && (
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Confirm Password
                </label>
                <div className="flex items-center rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 focus-within:border-[#0EA5A4] focus-within:bg-white dark:border-slate-700 dark:bg-slate-800 dark:focus-within:bg-slate-800">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full bg-transparent py-2.5 text-sm text-[#1F2937] outline-none dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((s) => !s)}
                    className="ml-2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? 'Please wait…' : isSignUp ? 'Create Account & Send Verification' : 'Sign In'}
            </button>

            {!isSignUp && (
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={busy}
                className="w-full py-1 text-center text-xs font-semibold text-[#0EA5A4] hover:underline"
              >
                Forgot Password?
              </button>
            )}
          </form>
        )}

        {/* Privacy promise line */}
        <div className="mt-5 flex items-start gap-2 rounded-2xl bg-[#FBF8F3] px-3 py-2.5 text-[11px] leading-snug text-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0EA5A4]" />
          <span>
            Your email stays completely private — friends only find you by{' '}
            <strong className="text-[#1F2937] dark:text-white">@username</strong> or{' '}
            <strong className="text-[#1F2937] dark:text-white">#ID</strong>.
          </span>
        </div>
      </div>

      {/* Footer trust line */}
      <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-400">
        <ShieldCheck className="h-3.5 w-3.5 text-[#0EA5A4]" />
        <span>Private identity on {APP_NAME}</span>
      </div>
    </div>
  );
};
