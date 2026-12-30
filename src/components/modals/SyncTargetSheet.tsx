import React, { useMemo, useState } from 'react';
import { Check, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';
import { SafeImage } from '../SafeImage';
import { hapticSuccess } from '../../utils/haptics';
import type { FeedPost, SyncDuration } from '../../types';

interface SyncTargetSheetProps {
  post: FeedPost | null;
  onClose: () => void;
}

const SYNC_DURATIONS: Array<{ label: string; value: SyncDuration }> = [
  { label: 'Live Co-Scroll', value: 'Live Co-Scroll' },
  { label: '24h', value: '24 Hours' },
  { label: '7d', value: '7 Days' },
];

export const SyncTargetSheet: React.FC<SyncTargetSheetProps> = ({ post, onClose }) => {
  const { state, startPostSyncSession } = useApp();
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [duration, setDuration] = useState<SyncDuration>('Live Co-Scroll');
  const [busy, setBusy] = useState(false);

  const candidates = useMemo(() => {
    const me = state.currentUser?.id;
    const blocked = new Set(state.currentUser?.blockedUserIds ?? []);
    const q = search.trim().toLowerCase().replace(/^[@#]/, '');
    return state.users
      .filter((u) => u.id !== me && !blocked.has(u.id))
      .filter((u) => {
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.numericId.includes(q)
        );
      })
      .sort((a, b) => {
        const friendDiff = Number(Boolean(b.isFriend)) - Number(Boolean(a.isFriend));
        if (friendDiff !== 0) return friendDiff;
        return Number(b.online) - Number(a.online);
      });
  }, [state.currentUser, state.users, search]);

  if (!post) return null;

  const toggleUser = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleStart = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      await startPostSyncSession({
        post,
        targetUserIds: selectedIds,
        duration,
      });
      hapticSuccess();
      setSelectedIds([]);
      setSearch('');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up dark:bg-slate-900 safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950">
              <RefreshCw className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[#1F2937] dark:text-white">
                Sync & Watch Together
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Pick friends to sync this {post.mediaType}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close sync sheet"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Bound Post Preview */}
        <div className="mb-3 flex items-center gap-2.5 rounded-2xl bg-[#F4F5F7] p-2 dark:bg-slate-800">
          <SafeImage
            src={post.imageUrl}
            alt={post.caption}
            className="h-12 w-12 shrink-0 rounded-xl object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-[#1F2937] dark:text-white">
              {post.caption}
            </p>
            <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
              @{post.authorUsername} • {post.mediaType.toUpperCase()}
            </p>
          </div>
        </div>

        {/* Duration pills */}
        <div className="mb-3 flex gap-1.5">
          {SYNC_DURATIONS.map((d) => (
            <button
              key={d.value}
              type="button"
              onClick={() => setDuration(d.value)}
              className={`flex-1 rounded-full py-2 text-xs font-bold transition ${
                duration === d.value
                  ? 'bg-[#0EA5A4] text-white shadow-xs'
                  : 'bg-[#F4F5F7] text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {/* Inline search */}
        <div className="mb-2 flex items-center gap-2 rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by @username or #ID..."
            className="w-full bg-transparent text-xs outline-none dark:text-white"
          />
        </div>

        {/* Friends / Users list */}
        <div className="max-h-56 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {candidates.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No matching contacts found. Try typing a @username or #ID.
            </p>
          ) : (
            candidates.map((u) => {
              const selected = selectedIds.includes(u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => toggleUser(u.id)}
                  className={`flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition ${
                    selected
                      ? 'border-[#0EA5A4] bg-[#E6F6F6]/70 dark:bg-teal-950/50'
                      : 'border-transparent hover:bg-[#F4F5F7] dark:hover:bg-slate-800'
                  }`}
                >
                  <Avatar
                    initial={u.initial}
                    bg={u.avatarBg}
                    ink={u.avatarInk}
                    photoUrl={u.photoUrl}
                    size="sm"
                    online={u.online}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-bold text-[#1F2937] dark:text-white">
                        {u.name}
                      </p>
                      {u.isFriend && (
                        <span className="rounded-full bg-teal-50 px-1.5 py-0.5 text-[9.5px] font-bold text-[#0EA5A4] dark:bg-teal-950">
                          Friend
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                      @{u.username} • #{u.numericId}
                    </p>
                  </div>
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? 'border-[#0EA5A4] bg-[#0EA5A4] text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {selected && <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          disabled={selectedIds.length === 0 || busy}
          onClick={handleStart}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-45"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Start Sync {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}
        </button>
      </div>
    </div>
  );
};
