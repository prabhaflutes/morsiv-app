import React, { useMemo, useState } from 'react';
import { Check, Globe, Lock, Search, UserCheck, Users, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';
import type { Visibility } from '../../types';

interface AudienceModalProps {
  open: boolean;
  onClose: () => void;
  initialVisibility: Visibility;
  initialAllowedUids?: string[];
  title?: string;
  onSave: (visibility: Visibility, allowedUids: string[]) => void | Promise<void>;
}

const AUDIENCE_OPTIONS: Array<{
  id: Visibility;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
  activeClass: string;
}> = [
  {
    id: 'public',
    label: 'Public (Everyone)',
    desc: 'Anyone on Morsiv can see this.',
    icon: Globe,
    activeClass: 'border-[#0EA5A4] bg-[#E6F6F6] text-[#0B8786] dark:bg-teal-950/60 dark:text-teal-300',
  },
  {
    id: 'friends',
    label: 'Friends Only',
    desc: 'Only your approved contacts can view.',
    icon: Users,
    activeClass: 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  },
  {
    id: 'specific',
    label: 'Specific People',
    desc: 'Hand-pick exact friends or users.',
    icon: UserCheck,
    activeClass: 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
  },
  {
    id: 'private',
    label: 'Only Me',
    desc: 'Hidden from everyone and masked in Co-Scroll.',
    icon: Lock,
    activeClass: 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  },
];

export const AudienceModal: React.FC<AudienceModalProps> = ({
  open,
  onClose,
  initialVisibility,
  initialAllowedUids = [],
  title = 'Who can see this?',
  onSave,
}) => {
  const { state } = useApp();
  const [visibility, setVisibility] = useState<Visibility>(initialVisibility);
  const [allowedUids, setAllowedUids] = useState<string[]>(initialAllowedUids);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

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
      .sort((a, b) => Number(Boolean(b.isFriend)) - Number(Boolean(a.isFriend)));
  }, [state.currentUser, state.users, search]);

  if (!open) return null;

  const toggleUid = (uid: string) => {
    setAllowedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleApply = async () => {
    setSaving(true);
    try {
      await onSave(visibility, visibility === 'specific' ? allowedUids : []);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up dark:bg-slate-900 safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#1F2937] dark:text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close audience selector"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2 overflow-y-auto pb-2">
          {AUDIENCE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = visibility === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setVisibility(opt.id)}
                className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${
                  active
                    ? opt.activeClass
                    : 'border-slate-200 bg-[#F4F5F7]/70 text-[#1F2937] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                }`}
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 dark:bg-slate-900/60">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{opt.label}</p>
                  <p className="text-[11px] opacity-80">{opt.desc}</p>
                </div>
                <span
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    active ? 'border-current bg-current/15' : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}

          {visibility === 'specific' && (
            <div className="mt-3 rounded-2xl border border-slate-200 bg-[#F4F5F7]/60 p-3 dark:border-slate-700 dark:bg-slate-800/70">
              <div className="mb-2 flex items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-2xs dark:bg-slate-900">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Find by name, @username, or #ID..."
                  className="w-full bg-transparent text-xs outline-none dark:text-white"
                />
              </div>

              {allowedUids.length > 0 && (
                <p className="mb-2 text-[11px] font-bold text-[#0EA5A4]">
                  {allowedUids.length} {allowedUids.length === 1 ? 'person' : 'people'} selected
                </p>
              )}

              <div className="max-h-44 space-y-1.5 overflow-y-auto">
                {candidates.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    No matching users found yet.
                  </p>
                ) : (
                  candidates.map((u) => {
                    const selected = allowedUids.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => toggleUid(u.id)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                          selected
                            ? 'bg-violet-100/80 dark:bg-violet-950/60'
                            : 'hover:bg-white dark:hover:bg-slate-900'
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
                          <p className="truncate text-xs font-bold text-[#1F2937] dark:text-white">
                            {u.name}
                          </p>
                          <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                            @{u.username} • #{u.numericId}
                          </p>
                        </div>
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full border ${
                            selected
                              ? 'border-violet-600 bg-violet-600 text-white'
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
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={saving || (visibility === 'specific' && allowedUids.length === 0)}
          onClick={handleApply}
          className="mt-3 w-full rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-45"
        >
          {saving ? 'Saving...' : 'Apply Audience'}
        </button>
      </div>
    </div>
  );
};
