import React, { useState } from 'react';
import { X } from 'lucide-react';
import { PHOTOS, SPINE_PALETTE } from '../../data/seed';
import type { MediaType, OpenLibrary } from '../../types';

interface ContributeModalProps {
  library: OpenLibrary | null;
  authorUsername: string;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    fullTitle: string;
    mediaType: MediaType;
    thumbnail: string;
    spineColor: string;
    ribbonColor: string;
    authorUsername: string;
    note: string;
  }) => void;
}

const SAMPLE_THUMBS = [
  { label: 'Mountain', url: PHOTOS.manaliSnow },
  { label: 'Coffee', url: PHOTOS.coffeePour },
  { label: 'Cycling', url: PHOTOS.cyclingGolden },
  { label: 'PCB', url: PHOTOS.pcbMacro },
  { label: 'Forest', url: PHOTOS.forestMist },
  { label: 'Vinyl', url: PHOTOS.vinylMusic },
];

export const ContributeModal: React.FC<ContributeModalProps> = ({
  library,
  authorUsername,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('reel');
  const [note, setNote] = useState('');
  const [thumbnail, setThumbnail] = useState(SAMPLE_THUMBS[0].url);
  const [swatchIdx, setSwatchIdx] = useState(0);

  if (!library) return null;

  const handleForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSubmit({
      title: title.trim(),
      fullTitle: title.trim(),
      mediaType,
      thumbnail,
      spineColor: SPINE_PALETTE[swatchIdx].color,
      ribbonColor: SPINE_PALETTE[swatchIdx].ribbon,
      authorUsername,
      note: note.trim(),
    });
    setTitle('');
    setNote('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <form
        onSubmit={handleForm}
        className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#1F2937]">Contribute to {library.name}</h2>
            <p className="text-[11px] text-slate-500">
              {library.mode === 'approval_required'
                ? 'Submission enters Pending Approvals for owner review.'
                : 'Appears immediately on the open shelves.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={22}
              placeholder="e.g. Ridge Sunrise"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['reel', 'post', 'story'] as MediaType[]).map((mt) => (
              <button
                key={mt}
                type="button"
                onClick={() => setMediaType(mt)}
                className={`rounded-full py-2 text-xs font-bold capitalize transition ${
                  mediaType === mt ? 'bg-[#0EA5A4] text-white' : 'bg-[#F4F5F7] text-slate-600'
                }`}
              >
                {mt}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Pick Cover Photo</label>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {SAMPLE_THUMBS.map((t) => (
                <button
                  key={t.url}
                  type="button"
                  onClick={() => setThumbnail(t.url)}
                  className={`h-12 w-16 shrink-0 overflow-hidden rounded-xl ${
                    thumbnail === t.url ? 'ring-2 ring-[#0EA5A4] ring-offset-1' : 'opacity-70'
                  }`}
                >
                  <img src={t.url} alt={t.label} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {SPINE_PALETTE.slice(0, 6).map((sw, idx) => (
              <button
                key={sw.color}
                type="button"
                onClick={() => setSwatchIdx(idx)}
                className={`h-7 w-7 rounded-full ${
                  swatchIdx === idx ? 'ring-2 ring-[#0EA5A4] ring-offset-2' : ''
                }`}
                style={{ backgroundColor: sw.color }}
              />
            ))}
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional short note for contributors..."
            className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white"
          />
        </div>

        <button
          type="submit"
          className="mt-4 w-full rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white"
        >
          {library.mode === 'approval_required' ? 'Submit for Approval' : 'Add to Open Library'}
        </button>
      </form>
    </div>
  );
};
