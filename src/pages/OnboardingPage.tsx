import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc, runTransaction } from 'firebase/firestore';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { AVATAR_SWATCHES } from '../data/palette';
import { db } from '../services/firebase';
import { DEFAULT_USER_SETTINGS, type UserProfile } from '../types';
import { formatFirebaseError } from '../utils/firebaseErrors';
import { compressImageFile, estimateDataUrlKB } from '../utils/imageCompress';
import { sanitizeUsernameInput, validateUsername } from '../utils/username';

interface OnboardingPageProps {
  uid: string;
  suggestedName?: string;
  onComplete: (profile: UserProfile) => void;
  onSignOut: () => void;
}

function generateNumericId(): string {
  return String(100000 + Math.floor(Math.random() * 900000));
}

export const OnboardingPage: React.FC<OnboardingPageProps> = ({
  uid,
  suggestedName = '',
  onComplete,
  onSignOut,
}) => {
  const [name, setName] = useState(suggestedName);
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);
  const [swatchIdx, setSwatchIdx] = useState(1);
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const normalizedUsername = sanitizeUsernameInput(username);
  const usernameCheck = validateUsername(normalizedUsername);

  // Real-time uniqueness check against `usernames/{username}`
  useEffect(() => {
    setError(null);
    if (!usernameCheck.valid) {
      setAvailable(null);
      setChecking(false);
      return;
    }
    if (!db) return;
    let cancelled = false;
    setChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const snap = await getDoc(doc(db!, 'usernames', normalizedUsername));
        if (!cancelled) {
          setAvailable(!snap.exists() || snap.data()?.uid === uid);
        }
      } catch {
        if (!cancelled) setAvailable(null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalizedUsername, usernameCheck.valid, uid]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setError(null);
      const compressed = await compressImageFile(file, {
        maxDimension: 256,
        maxBytes: 70 * 1024,
      });
      setPhotoUrl(compressed);
    } catch (err) {
      setError(formatFirebaseError(err));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter your full name.');
      return;
    }
    if (!usernameCheck.valid) {
      setError(usernameCheck.reason || 'Please choose a valid @username.');
      return;
    }
    if (available === false) {
      setError(`@${normalizedUsername} is already taken. Try another one.`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const numericId = generateNumericId();
      const swatch = AVATAR_SWATCHES[swatchIdx];
      const initial = cleanName.charAt(0).toUpperCase() || 'M';

      // CRITICAL PRIVACY RULE: NO email stored anywhere in public Firestore documents
      const profile: UserProfile = {
        id: uid,
        name: cleanName,
        fullNameLower: cleanName.toLowerCase(),
        username: normalizedUsername,
        usernameLower: normalizedUsername,
        numericId,
        initial,
        avatarBg: swatch.bg,
        avatarInk: swatch.ink,
        ...(photoUrl ? { photoUrl } : {}),
        online: true,
        bio: bio.trim() || `Curating shelves on ${APP_NAME}.`,
        blockedUserIds: [],
        settings: DEFAULT_USER_SETTINGS,
        friendIds: [],
        createdAt: Date.now(),
      };

      const usernameRef = doc(db, 'usernames', normalizedUsername);
      const userRef = doc(db, 'users', uid);

      await runTransaction(db, async (tx) => {
        const existing = await tx.get(usernameRef);
        if (existing.exists() && existing.data()?.uid !== uid) {
          throw new Error(`@${normalizedUsername} was just claimed. Please pick another.`);
        }
        tx.set(usernameRef, { uid, createdAt: Date.now() });
        tx.set(userRef, profile);
      });

      onComplete(profile);
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const swatch = AVATAR_SWATCHES[swatchIdx];

  return (
    <div className="safe-top safe-bottom flex min-h-[100dvh] w-full flex-col justify-between bg-gradient-to-b from-[#FBF8F3] via-white to-[#F4F5F7] px-5 py-6 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F6F6] px-3 py-1 text-xs font-bold text-[#0EA5A4] dark:bg-teal-950 dark:text-teal-300">
          <Sparkles className="h-3.5 w-3.5" />
          Step 1 of 1
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-600 shadow-xs dark:bg-slate-800 dark:text-slate-300"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="my-4 rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-[0_16px_42px_-16px_rgba(31,41,55,0.14)] dark:border-slate-800 dark:bg-slate-900"
      >
        <h1 className="text-xl font-extrabold text-[#1F2937] dark:text-white">
          Claim Your {APP_NAME} ID
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          We&apos;ll assign a unique 6-digit <strong className="text-[#0EA5A4]">#ID</strong>. Your
          email is never stored publicly.
        </p>

        {/* Avatar Picker */}
        <div className="my-4 flex flex-col items-center">
          <div className="relative">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt="Profile preview"
                className="h-20 w-20 rounded-full object-cover ring-4 ring-[#FBF8F3] dark:ring-slate-800"
              />
            ) : (
              <div
                className="flex h-20 w-20 items-center justify-center rounded-full text-2xl font-extrabold ring-4 ring-[#FBF8F3] dark:ring-slate-800"
                style={{ backgroundColor: swatch.bg, color: swatch.ink }}
              >
                {name.trim().charAt(0).toUpperCase() || 'M'}
              </div>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full bg-[#0EA5A4] text-white shadow-md"
              aria-label="Upload avatar"
            >
              <Camera className="h-4 w-4" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarChange}
              className="hidden"
            />
          </div>
          {photoUrl ? (
            <p className="mt-1.5 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400">
              Compressed to {estimateDataUrlKB(photoUrl)} KB (max 70 KB) • Ready
            </p>
          ) : (
            <div className="mt-2.5 flex items-center gap-1.5">
              {AVATAR_SWATCHES.slice(0, 6).map((s, idx) => (
                <button
                  key={s.bg}
                  type="button"
                  onClick={() => setSwatchIdx(idx)}
                  className={`h-5 w-5 rounded-full transition ${
                    swatchIdx === idx ? 'ring-2 ring-[#0EA5A4] ring-offset-1' : ''
                  }`}
                  style={{ backgroundColor: s.bg }}
                  aria-label="Choose avatar color"
                />
              ))}
            </div>
          )}
        </div>

        {error && (
          <div className="mb-3 flex items-start gap-2 rounded-2xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm font-medium text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
              Unique @username
            </label>
            <div className="flex items-center rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 focus-within:border-[#0EA5A4] focus-within:bg-white dark:border-slate-700 dark:bg-slate-800">
              <span className="mr-1 text-sm font-bold text-[#0EA5A4]">@</span>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(sanitizeUsernameInput(e.target.value))}
                placeholder="aarav.s"
                maxLength={20}
                className="w-full bg-transparent text-sm font-medium text-[#1F2937] outline-none dark:text-white"
              />
              {checking && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" />}
              {!checking && usernameCheck.valid && available === true && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              )}
              {!checking && (available === false || (normalizedUsername.length > 0 && !usernameCheck.valid)) && (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
              )}
            </div>
            <p
              className={`mt-1 text-[11px] font-medium ${
                normalizedUsername.length > 0 && !usernameCheck.valid
                  ? 'text-rose-600 dark:text-rose-400'
                  : available === true
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : available === false
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {normalizedUsername.length > 0 && !usernameCheck.valid
                ? usernameCheck.reason
                : available === true
                ? `Available — @${normalizedUsername} is yours!`
                : available === false
                ? `Taken — @${normalizedUsername} is already in use.`
                : '3–20 chars • a–z, 0–9, _, . (no leading, trailing, or double dots).'}
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
              1-line bio (optional)
            </label>
            <input
              type="text"
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Music, mountain rides & weekend builds"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || checking || !usernameCheck.valid || available === false}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? 'Claiming ID…' : `Claim @${normalizedUsername || 'id'} & Enter ${APP_NAME}`}
        </button>
      </form>

      <p className="text-center text-[11px] text-slate-400">
        Your unique #ID is assigned automatically on creation.
      </p>
    </div>
  );
};
