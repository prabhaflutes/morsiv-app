import React, { useState } from 'react';
import { Check, Users, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { SyncDuration, SyncPermission } from '../../types';
import { Avatar } from '../Avatar';

interface SyncModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (groupId: string) => void;
}

const DURATIONS: SyncDuration[] = ['24 Hours', '7 Days', 'Always'];

export const SyncModal: React.FC<SyncModalProps> = ({ open, onClose, onCreated }) => {
  const { state, createOrUpdateSyncGroup } = useApp();
  const [groupName, setGroupName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [duration, setDuration] = useState<SyncDuration>('7 Days');
  const [permission, setPermission] = useState<SyncPermission>('Co-Edit');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const friends = state.users.filter((u) => u.isFriend);

  const toggleUser = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      const defaultName =
        selectedIds.length === 1
          ? `${friends.find((f) => f.id === selectedIds[0])?.name ?? 'Friend'} & You`
          : `Sync Crew (${selectedIds.length + 1})`;
      const id = await createOrUpdateSyncGroup({
        name: groupName.trim() || defaultName,
        memberIds: selectedIds,
        duration,
        permission,
      });
      setGroupName('');
      setSelectedIds([]);
      if (id) onCreated?.(id);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6F6F6] text-[#0EA5A4]">
              <Users className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-[#1F2937]">Multi-Person Library Sync</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600">
              Select 1 or more friends
            </label>
            {friends.length === 0 ? (
              <p className="rounded-2xl bg-[#F4F5F7] px-3 py-5 text-center text-xs text-slate-500">
                No friends added yet — search by @username or #ID in Search to add friends first.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {friends.map((u) => {
                  const picked = selectedIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleUser(u.id)}
                      className={`flex items-center gap-2 rounded-2xl border p-2 text-left transition ${
                        picked
                          ? 'border-[#0EA5A4] bg-[#E6F6F6]'
                          : 'border-slate-200 bg-[#F4F5F7]'
                      }`}
                    >
                      <Avatar
                        initial={u.initial}
                        bg={u.avatarBg}
                        ink={u.avatarInk}
                        photoUrl={u.photoUrl}
                        size="xs"
                        online={u.online}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#1F2937]">{u.name}</p>
                        <p className="truncate text-[10px] text-slate-500">@{u.username}</p>
                      </div>
                      {picked && (
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#0EA5A4] text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Group / Sync Label (optional)
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder={selectedIds.length > 1 ? 'e.g. Weekend Trip Crew' : 'e.g. Shared Picks'}
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600">Duration</label>
            <div className="grid grid-cols-3 gap-2">
              {DURATIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDuration(d)}
                  className={`rounded-full py-2 text-xs font-bold transition ${
                    duration === d
                      ? 'bg-[#0EA5A4] text-white'
                      : 'bg-[#F4F5F7] text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600">Permission</label>
            <div className="grid grid-cols-2 gap-2">
              {(['Co-Edit', 'View Only'] as SyncPermission[]).map((perm) => (
                <button
                  key={perm}
                  type="button"
                  onClick={() => setPermission(perm)}
                  className={`rounded-2xl border py-2.5 text-xs font-bold transition ${
                    permission === perm
                      ? 'border-[#0EA5A4] bg-[#E6F6F6] text-[#0B8786]'
                      : 'border-slate-200 bg-[#F4F5F7] text-slate-600'
                  }`}
                >
                  {perm}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={selectedIds.length === 0 || busy}
          className="mt-5 w-full rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm disabled:opacity-40"
        >
          {busy
            ? 'Creating sync…'
            : `Start Sync (${selectedIds.length + 1} ${selectedIds.length + 1 === 2 ? 'person pair' : 'people'})`}
        </button>
      </form>
    </div>
  );
};
