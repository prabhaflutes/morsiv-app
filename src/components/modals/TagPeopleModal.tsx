import React, { useMemo, useState } from 'react';
import { Check, Search, Tag, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';
import type { TaggedUser } from '../../types';

interface TagPeopleModalProps {
  open: boolean;
  onClose: () => void;
  initialTagged: TaggedUser[];
  onSave: (tagged: TaggedUser[]) => void;
}

export const TagPeopleModal: React.FC<TagPeopleModalProps> = ({
  open,
  onClose,
  initialTagged,
  onSave,
}) => {
  const { state } = useApp();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<TaggedUser[]>(initialTagged);

  const candidates = useMemo(() => {
    const me = state.currentUser?.id;
    const blocked = new Set(state.currentUser?.blockedUserIds ?? []);
    const q = search.trim().toLowerCase().replace(/^[@#]/, '');
    return state.users
      .filter((u) => u.id !== me && !blocked.has(u.id))
      .filter(
        (u) =>
          !q ||
          u.name.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.numericId.includes(q)
      )
      .sort((a, b) => Number(Boolean(b.isFriend)) - Number(Boolean(a.isFriend)));
  }, [state.currentUser, state.users, search]);

  if (!open) return null;

  const toggle = (u: typeof candidates[number]) => {
    setSelected((prev) => {
      if (prev.some((t) => t.uid === u.id)) {
        return prev.filter((t) => t.uid !== u.id);
      }
      return [
        ...prev,
        {
          uid: u.id,
          username: u.username,
          name: u.name,
          initial: u.initial,
          avatarBg: u.avatarBg,
          avatarInk: u.avatarInk,
          ...(u.photoUrl ? { photoUrl: u.photoUrl } : {}),
        },
      ];
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="safe-bottom flex max-h-[82vh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Tag className="h-4.5 w-4.5 text-[#0EA5A4]" />
            <h2 className="text-base font-extrabold text-[#1F2937] dark:text-white">Tag People</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-3 flex items-center gap-2 rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, @username, or #ID..."
            className="w-full bg-transparent text-xs outline-none dark:text-white"
          />
        </div>

        <div className="max-h-60 flex-1 space-y-1.5 overflow-y-auto">
          {candidates.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No matching users found.</p>
          ) : (
            candidates.map((u) => {
              const active = selected.some((t) => t.uid === u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => toggle(u)}
                  className={`flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left transition ${
                    active ? 'bg-[#E6F6F6] dark:bg-teal-950/50' : 'hover:bg-[#F4F5F7] dark:hover:bg-slate-800'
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
                    <p className="truncate text-[10.5px] text-slate-500">
                      @{u.username} • #{u.numericId}
                    </p>
                  </div>
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full border ${
                      active
                        ? 'border-[#0EA5A4] bg-[#0EA5A4] text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onSave(selected);
            onClose();
          }}
          className="mt-3 w-full rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white"
        >
          Done {selected.length > 0 ? `(${selected.length} tagged)` : ''}
        </button>
      </div>
    </div>
  );
};
