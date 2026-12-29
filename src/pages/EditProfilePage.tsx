import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Loader2,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db } from '../services/firebase';
import { formatFirebaseError } from '../utils/firebaseErrors';
import { compressImageFile, estimateDataUrlKB } from '../utils/imageCompress';
import { sanitizeUsernameInput, validateUsername } from '../utils/username';

export const EditProfilePage: React.FC = () => {
  const { state, setOverlayView, updateProfileDetails } = useApp();
  const user = state.currentUser;

  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [dob, setDob] = useState(user?.dob ?? '');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(user?.photoUrl);
  const [removePhoto, setRemovePhoto] = useState(false);

  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const normalizedUsername = sanitizeUsernameInput(username);
  const usernameCheck = validateUsername(normalizedUsername);
  const unchangedUsername = user && normalizedUsername === user.username.toLowerCase();

  useEffect(() => {
    setError(null);
    if (!user || !db) return;
    if (!usernameCheck.valid) {
      setAvailable(false);
      setChecking(false);
      return;
    }
    if (unchangedUsername) {
      setAvailable(true);
      setChecking(false);
      return;
    }

    let cancelled = false;
    setChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const snap = await getDoc(doc(db!, 'usernames', normalizedUsername));
        if (!cancelled) {
          setAvailable(!snap.exists() || snap.data()?.uid === user.id);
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
  }, [normalizedUsername, usernameCheck.valid, unchangedUsername, user]);

  if (!user) return null;

  const handleAvatarPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setError(null);
      const compressed = await compressImageFile(file, {
        maxDimension: 256,
        maxBytes: 70 * 1024,
      });
      setPhotoUrl(compressed);
      setRemovePhoto(false);
    } catch (err) {
      setError(formatFirebaseError(err));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!usernameCheck.valid) {
      setError(usernameCheck.reason || 'Please enter a valid @username.');
      return;
    }
    if (available === false) {
      setError(`@${normalizedUsername} is already taken.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateProfileDetails({
        name,
        username: normalizedUsername,
        bio,
        city,
        dob,
        photoUrl: removePhoto ? undefined : photoUrl,
        removePhoto,
      });
      setOverlayView('profile');
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const displayPhoto = removePhoto ? undefined : photoUrl;

  return (
    <div className="safe-top safe-bottom fixed inset-0 z-40 mx-auto flex max-w-md flex-col bg-[#FBF8F3] dark:bg-slate-950">
      <header className="flex items-center justify-between border-b border-slate-200/70 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setOverlayView('profile')}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#1F2937] hover:bg-[#F4F5F7] dark:text-white dark:hover:bg-slate-800"
          aria-label="Back to Profile"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-[16px] font-extrabold text-[#1F2937] dark:text-white">Edit Profile</h1>
        <div className="w-9" />
      </header>

      <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-4 py-5 no-scrollbar">
        <div className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {/* Avatar */}
          <div className="mb-5 flex flex-col items-center">
            <div className="relative">
              {displayPhoto ? (
                <img
                  src={displayPhoto}
                  alt={user.name}
                  className="h-24 w-24 rounded-full object-cover ring-4 ring-[#FBF8F3] dark:ring-slate-800"
                />
              ) : (
                <div
                  className="flex h-24 w-24 items-center justify-center rounded-full text-3xl font-extrabold ring-4 ring-[#FBF8F3] dark:ring-slate-800"
                  style={{ backgroundColor: user.avatarBg, color: user.avatarInk }}
                >
                  {name.trim().charAt(0).toUpperCase() || user.initial}
                </div>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full bg-[#0EA5A4] text-white shadow-md"
                aria-label="Change avatar"
              >
                <Camera className="h-4 w-4" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarPick}
                className="hidden"
              />
            </div>
            <div className="mt-2 flex items-center gap-3 text-[11px] font-medium">
              {displayPhoto && displayPhoto.startsWith('data:') && (
                <span className="text-emerald-600 dark:text-emerald-400">
                  {estimateDataUrlKB(displayPhoto)} KB (≤ 70 KB)
                </span>
              )}
              {displayPhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setRemovePhoto(true);
                    setPhotoUrl(undefined);
                  }}
                  className="inline-flex items-center gap-1 text-rose-600 hover:underline"
                >
                  <Trash2 className="h-3 w-3" /> Remove
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="mb-3.5 flex items-start gap-2 rounded-2xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm font-medium text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                @username
              </label>
              <div className="flex items-center rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 focus-within:border-[#0EA5A4] focus-within:bg-white dark:border-slate-700 dark:bg-slate-800">
                <span className="mr-1 text-sm font-bold text-[#0EA5A4]">@</span>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(sanitizeUsernameInput(e.target.value))}
                  maxLength={20}
                  className="w-full bg-transparent text-sm font-medium text-[#1F2937] outline-none dark:text-white"
                />
                {checking && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
                {!checking && usernameCheck.valid && available === true && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                )}
                {!checking && (!usernameCheck.valid || available === false) && (
                  <AlertCircle className="h-4 w-4 text-rose-500" />
                )}
              </div>
              <p
                className={`mt-1 text-[11px] font-medium ${
                  !usernameCheck.valid || available === false
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {!usernameCheck.valid
                  ? usernameCheck.reason
                  : unchangedUsername
                  ? 'Current username'
                  : available === true
                  ? `Available — @${normalizedUsername}`
                  : available === false
                  ? `Taken — @${normalizedUsername}`
                  : 'Checking availability…'}
              </p>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Bio</label>
                <span className="text-[10.5px] text-slate-400">{bio.length}/160</span>
              </div>
              <textarea
                rows={3}
                maxLength={160}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell friends what you curate..."
                className="w-full resize-none rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  City (optional)
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Bengaluru"
                  className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3 py-2.5 text-xs font-medium text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
            <p className="text-[10.5px] text-slate-400">
              Your age is hidden by default unless you enable “Show Age” inside Settings → Privacy.
            </p>
          </div>

          <button
            type="submit"
            disabled={saving || checking || !usernameCheck.valid || available === false}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Profile
          </button>
        </div>
      </form>
    </div>
  );
};
