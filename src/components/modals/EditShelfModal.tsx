import React, { useState } from 'react';
import { Globe2, Library, Lock, ShieldCheck, X } from 'lucide-react';
import { PHOTOS } from '../../data/seed';
import type { OpenLibraryMode } from '../../types';

interface CreateModalProps {
  open: boolean;
  onClose: () => void;
  onCreatePersonalShelf: (name: string, subtitle: string) => void;
  onCreateOpenLibrary: (opts: {
    name: string;
    topic: string;
    description: string;
    mode: OpenLibraryMode;
    coverImage: string;
  }) => void;
  renameShelfTarget?: { id: string; name: string } | null;
  onRenameShelf?: (id: string, newName: string) => void;
}

const COVER_OPTIONS = [
  PHOTOS.roadTrip,
  PHOTOS.booksWarm,
  PHOTOS.coffeePour,
  PHOTOS.esp32Chip,
  PHOTOS.vinylMusic,
  PHOTOS.kyotoTemple,
];

export const EditShelfModal: React.FC<CreateModalProps> = ({
  open,
  onClose,
  onCreatePersonalShelf,
  onCreateOpenLibrary,
  renameShelfTarget,
  onRenameShelf,
}) => {
  const [choice, setChoice] = useState<'picker' | 'personal' | 'open'>('picker');
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<OpenLibraryMode>('approval_required');
  const [coverImage, setCoverImage] = useState(COVER_OPTIONS[0]);
  const [renameVal, setRenameVal] = useState('');

  React.useEffect(() => {
    if (open) {
      setChoice('picker');
      setName('');
      setSubtitle('');
      setTopic('');
      setDescription('');
      setMode('approval_required');
      setCoverImage(COVER_OPTIONS[0]);
      setRenameVal(renameShelfTarget?.name ?? '');
    }
  }, [open, renameShelfTarget]);

  if (!open) return null;

  if (renameShelfTarget && onRenameShelf) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (renameVal.trim()) onRenameShelf(renameShelfTarget.id, renameVal.trim());
            onClose();
          }}
          className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl animate-slide-up"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#1F2937]">Rename Shelf</h2>
            <button type="button" onClick={onClose} className="rounded-full p-1 text-slate-400 hover:bg-slate-100">
              <X className="h-5 w-5" />
            </button>
          </div>
          <input
            type="text"
            value={renameVal}
            onChange={(e) => setRenameVal(e.target.value)}
            autoFocus
            className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm font-medium outline-none focus:border-[#0EA5A4] focus:bg-white"
          />
          <button
            type="submit"
            className="mt-4 w-full rounded-2xl bg-[#0EA5A4] py-2.5 text-sm font-bold text-white"
          >
            Save Shelf Name
          </button>
        </form>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#1F2937]">
            {choice === 'picker'
              ? 'Create in Library'
              : choice === 'personal'
              ? 'New Personal Shelf'
              : 'New Open Library'}
          </h2>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {choice === 'picker' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setChoice('personal')}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-slate-200 bg-[#FBF8F3] p-4 text-left transition hover:border-[#0EA5A4]"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E6F6F6] text-[#0EA5A4]">
                <Library className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#1F2937]">New Personal Shelf</p>
                <p className="text-xs text-slate-500">Organize your own Reels, Posts & Stories on a oak plaque shelf.</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setChoice('open')}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-slate-200 bg-[#F4F5F7] p-4 text-left transition hover:border-[#0EA5A4]"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <Globe2 className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#1F2937]">New Open Library</p>
                <p className="text-xs text-slate-500">Public topic space where anyone can contribute or await approval.</p>
              </div>
            </button>
          </div>
        )}

        {choice === 'personal' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              onCreatePersonalShelf(name, subtitle);
              onClose();
            }}
            className="space-y-3.5"
          >
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Shelf Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g. Recipes, Film Ideas, Weekend Hikes"
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Brass Plaque Subtitle (optional)</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g. Saved Favorites"
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setChoice('picker')}
                className="rounded-2xl bg-[#F4F5F7] px-4 py-2.5 text-sm font-bold text-slate-600"
              >
                Back
              </button>
              <button type="submit" className="flex-1 rounded-2xl bg-[#0EA5A4] py-2.5 text-sm font-bold text-white">
                Create Shelf
              </button>
            </div>
          </form>
        )}

        {choice === 'open' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              onCreateOpenLibrary({ name, topic, description, mode, coverImage });
              onClose();
            }}
            className="space-y-3.5"
          >
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Library Title</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Street Coffee"
                  className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Topic</label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Food & Cafes"
                  className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What should people contribute to this library?"
                className="w-full resize-none rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3 py-2 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">Contribution Mode</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('approval_required')}
                  className={`flex flex-col items-start rounded-2xl border p-3 text-left transition ${
                    mode === 'approval_required'
                      ? 'border-[#0EA5A4] bg-[#E6F6F6]'
                      : 'border-slate-200 bg-[#F4F5F7]'
                  }`}
                >
                  <ShieldCheck className="mb-1 h-4 w-4 text-[#0EA5A4]" />
                  <span className="text-xs font-bold text-[#1F2937]">Owner Approval Required</span>
                  <span className="mt-0.5 text-[10px] leading-snug text-slate-500">
                    Review submissions in Pending Approvals.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('open_for_all')}
                  className={`flex flex-col items-start rounded-2xl border p-3 text-left transition ${
                    mode === 'open_for_all'
                      ? 'border-[#0EA5A4] bg-[#E6F6F6]'
                      : 'border-slate-200 bg-[#F4F5F7]'
                  }`}
                >
                  <Lock className="mb-1 h-4 w-4 text-[#7A9A7E]" />
                  <span className="text-xs font-bold text-[#1F2937]">Open for All</span>
                  <span className="mt-0.5 text-[10px] leading-snug text-slate-500">
                    Items appear live right away.
                  </span>
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">Cover Photo</label>
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {COVER_OPTIONS.map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setCoverImage(src)}
                    className={`h-12 w-16 shrink-0 overflow-hidden rounded-xl ${
                      coverImage === src ? 'ring-2 ring-[#0EA5A4] ring-offset-1' : 'opacity-70'
                    }`}
                  >
                    <img src={src} alt="Cover choice" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setChoice('picker')}
                className="rounded-2xl bg-[#F4F5F7] px-4 py-2.5 text-sm font-bold text-slate-600"
              >
                Back
              </button>
              <button type="submit" className="flex-1 rounded-2xl bg-[#0EA5A4] py-2.5 text-sm font-bold text-white">
                Create Open Library
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
