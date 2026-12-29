import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Library,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { APP_NAME, APP_TAGLINE } from '../config/brand';
import { auth, isFirebaseConfigured, missingFirebaseVars } from '../services/firebase';

type AuthMode = 'options' | 'email';

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in was canceled before completing.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Please choose a password with at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts right now. Please wait a minute and try again.';
    default:
      return (err as { message?: string })?.message || 'Sign-in failed. Please try again.';
  }
}

export const AuthPage: React.FC = () => {
  const [mode, setMode] = useState<AuthMode>('options');
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
          throw new Error('Google Sign-In did not return an ID token. Verify google-services.json and SHA-1 fingerprint.');
        }
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
      } else {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await signInWithPopup(auth, provider);
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (isSignUp) {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!auth) return;
    if (!email.trim()) {
      setError('Enter your email address above first to receive a password reset link.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Password reset email sent! Check your inbox and spam folder.');
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="safe-top safe-bottom flex min-h-[100dvh] w-full flex-col justify-between bg-gradient-to-b from-[#FBF8F3] via-white to-[#F4F5F7] px-5 py-8">
      {/* Top Brand Mark */}
      <div className="pt-4 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#0EA5A4] shadow-[0_12px_28px_-8px_rgba(14,165,164,0.45)]">
          <Library className="h-8 w-8 text-white" strokeWidth={2.2} />
        </div>
        <h1 className="mt-4 text-[32px] font-extrabold tracking-tight text-[#1F2937]">
          {APP_NAME}
        </h1>
        <p className="mt-1 text-sm font-medium text-slate-500">{APP_TAGLINE}</p>
      </div>

      {/* Center Auth Card */}
      <div className="my-6 rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-[0_16px_42px_-16px_rgba(31,41,55,0.16)]">
        {!isFirebaseConfigured && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-left text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">Firebase setup required</p>
                <p className="mt-0.5 leading-relaxed text-amber-800">
                  Add your Vite env variables to <code className="font-mono">.env.local</code>,
                  Vercel, or GitHub Secrets to enable real sign-in:
                </p>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 font-mono text-[10.5px] text-amber-900">
                  {missingFirebaseVars.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-3.5 flex items-start gap-2 rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="mb-3.5 flex items-start gap-2 rounded-2xl bg-[#E6F6F6] px-3.5 py-2.5 text-xs font-medium text-[#0B8786]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {mode === 'options' && (
          <div className="space-y-3">
            <h2 className="text-center text-base font-extrabold text-[#1F2937]">
              Sign in or create your space
            </h2>

            {/* Continue with Google (Native on Android, Popup on Web) */}
            <button
              type="button"
              disabled={busy || !isFirebaseConfigured}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-[#1F2937] shadow-xs transition hover:bg-[#F4F5F7] active:scale-[0.98] disabled:opacity-50"
            >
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
              Continue with Google
            </button>

            {/* Email & Password */}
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
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            <div className="mb-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('options');
                  setError(null);
                  setNotice(null);
                }}
                className="rounded-full p-1 text-slate-500 hover:bg-[#F4F5F7]"
                aria-label="Back to sign-in methods"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h2 className="text-sm font-extrabold text-[#1F2937]">
                {isSignUp ? 'Create Account' : 'Sign In with Email'}
              </h2>
            </div>

            <div className="grid grid-cols-2 rounded-full bg-[#F4F5F7] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setIsSignUp(false)}
                className={`rounded-full py-1.5 transition ${
                  !isSignUp ? 'bg-white text-[#0EA5A4] shadow-xs' : 'text-slate-500'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setIsSignUp(true)}
                className={`rounded-full py-1.5 transition ${
                  isSignUp ? 'bg-white text-[#0EA5A4] shadow-xs' : 'text-slate-500'
                }`}
              >
                Create Account
              </button>
            </div>

            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min. 6 characters)"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50"
            >
              {busy ? 'Please wait…' : isSignUp ? 'Create Account' : 'Sign In'}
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
        <div className="mt-5 flex items-start gap-2 rounded-2xl bg-[#FBF8F3] px-3 py-2.5 text-[11px] leading-snug text-slate-600">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0EA5A4]" />
          <span>
            Zero phone numbers required — your email stays private, and friends only find you by{' '}
            <strong className="text-[#1F2937]">@username</strong> or{' '}
            <strong className="text-[#1F2937]">#ID</strong>.
          </span>
        </div>
      </div>

      {/* Footer trust line */}
      <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-400">
        <ShieldCheck className="h-3.5 w-3.5 text-[#0EA5A4]" />
        <span>Phone-free public identity on {APP_NAME}</span>
      </div>
    </div>
  );
};
