import React, { useEffect, useState } from 'react';
import { Globe2, Library, Users, X } from 'lucide-react';
import { SPINE_PALETTE } from '../../data/palette';
import { useApp } from '../../context/AppContext';
import type { FeedPost } from '../../types';

interface SaveToLibraryModalProps {
  post: FeedPost | null;
  onClose: () => void;
}

export const SaveToLibraryModal: React.FC<SaveToLibraryModalProps> = ({ post, onClose }) => {
  const { state, saveItemToShelf } = useApp();
  const [bookName, setBookName] = useState('');
  const [destKind, setDestKind] = useState<'personal' | 'sync' | 'open'>('personal');
  const [selectedShelfId, setSelectedShelfId] = useState(state.myShelves[0]?.id ?? '');
  const [selectedGroupId, setSelectedGroupId] = useState(state.syncGroups[0]?.id ?? '');
  const [selectedOpenId, setSelectedOpenId] = useState(state.openLibraries[0]?.id ?? '');
  const [spineColor, setSpineColor] = useState(SPINE_PALETTE[0].color);
  const [ribbonColor, setRibbonColor] = useState(SPINE_PALETTE[0].ribbon);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (post) {
      setBookName(post.suggestedBookTitle);
      setSelectedShelfId(post.suggestedShelf || state.myShelves[0]?.id || '');
      setSelectedGroupId(state.syncGroups[0]?.id ?? '');
      setSelectedOpenId(state.openLibraries[0]?.id ?? '');
      setNote('');
      setDestKind('personal');
    }
  }, [post, state.myShelves, state.syncGroups, state.openLibraries]);

  if (!post) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const itemPayload = {
      title: bookName.trim() || post.suggestedBookTitle,
      fullTitle: post.caption,
      mediaType: post.mediaType,
      thumbnail: post.imageUrl,
      spineColor,
      ribbonColor,
      authorUsername: post.authorUsername,
      note: note.trim() || post.caption,
      duration: post.duration,
      sourcePostId: post.id,
    };

    if (destKind === 'personal' && selectedShelfId) {
      saveItemToShelf({ kind: 'personal', shelfId: selectedShelfId }, itemPayload);
    } else if (destKind === 'sync' && selectedGroupId) {
      const group = state.syncGroups.find((g) => g.id === selectedGroupId);
      const shelfId = group?.shelves[0]?.id;
      if (shelfId) saveItemToShelf({ kind: 'sync', groupId: selectedGroupId, shelfId }, itemPayload);
    } else if (destKind === 'open' && selectedOpenId) {
      saveItemToShelf({ kind: 'open', openLibraryId: selectedOpenId }, itemPayload);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#1F2937]">Save to Library</h2>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-[#FBF8F3] p-2.5">
          <img src={post.imageUrl} alt={post.caption} className="h-14 w-12 rounded-xl object-cover" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#0EA5A4]">@{post.authorUsername}</p>
            <p className="truncate text-xs font-medium text-[#1F2937]">{post.caption}</p>
          </div>
        </div>

        <div className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Custom Book Spine Title</label>
            <input
              type="text"
              value={bookName}
              onChange={(e) => setBookName(e.target.value)}
              maxLength={20}
              required
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm font-medium outline-none focus:border-[#0EA5A4] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#F4F5F7] p-1">
            {[
              { id: 'personal' as const, label: 'My Library', icon: Library },
              { id: 'sync' as const, label: 'Synced', icon: Users },
              { id: 'open' as const, label: 'Open Lib', icon: Globe2 },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDestKind(t.id)}
                  className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition ${
                    destKind === t.id ? 'bg-white text-[#0EA5A4] shadow-sm' : 'text-slate-500'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {destKind === 'personal' &&
            (state.myShelves.length === 0 ? (
              <p className="rounded-2xl bg-[#F4F5F7] px-3 py-2.5 text-xs text-slate-500">
                Create your first shelf in Library to save items here.
              </p>
            ) : (
              <select
                value={selectedShelfId}
                onChange={(e) => setSelectedShelfId(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm font-medium outline-none"
              >
                {state.myShelves.map((s) => (
                  <option key={s.id} value={s.id}>
                    Shelf: {s.name}
                  </option>
                ))}
              </select>
            ))}

          {destKind === 'sync' &&
            (state.syncGroups.length === 0 ? (
              <p className="rounded-2xl bg-[#F4F5F7] px-3 py-2.5 text-xs text-slate-500">
                No synced groups yet. Start one from Library → Synced.
              </p>
            ) : (
              <select
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm font-medium outline-none"
              >
                {state.syncGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.memberIds.length} people)
                  </option>
                ))}
              </select>
            ))}

          {destKind === 'open' &&
            (state.openLibraries.length === 0 ? (
              <p className="rounded-2xl bg-[#F4F5F7] px-3 py-2.5 text-xs text-slate-500">
                No open libraries yet. Create one in Library → + Create.
              </p>
            ) : (
              <select
                value={selectedOpenId}
                onChange={(e) => setSelectedOpenId(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm font-medium outline-none"
              >
                {state.openLibraries.map((lib) => (
                  <option key={lib.id} value={lib.id}>
                    {lib.name} ({lib.mode === 'open_for_all' ? 'Instant' : 'Needs Approval'})
                  </option>
                ))}
              </select>
            ))}

          <div className="flex items-center gap-2">
            {SPINE_PALETTE.slice(0, 6).map((sw) => (
              <button
                key={sw.color}
                type="button"
                onClick={() => {
                  setSpineColor(sw.color);
                  setRibbonColor(sw.ribbon);
                }}
                className={`h-7 w-7 rounded-full ${
                  spineColor === sw.color ? 'ring-2 ring-[#0EA5A4] ring-offset-2' : ''
                }`}
                style={{ backgroundColor: sw.color }}
                aria-label={sw.name}
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          className="mt-5 w-full rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white shadow-sm"
        >
          {destKind === 'open' ? 'Submit to Open Library' : 'Save Book to Shelf'}
        </button>
      </form>
    </div>
  );
};
