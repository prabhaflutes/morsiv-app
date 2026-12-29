import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { SPINE_PALETTE } from '../../data/palette';
import type { LibraryItem, Shelf } from '../../types';

interface EditItemModalProps {
  open: boolean;
  item: LibraryItem | null;
  shelfId: string;
  availableShelves: Shelf[];
  onClose: () => void;
  onSave: (
    patch: { title: string; spineColor: string; ribbonColor: string; note: string },
    moveToShelfId: string
  ) => void;
  onDelete: () => void;
}

export const EditItemModal: React.FC<EditItemModalProps> = ({
  open,
  item,
  shelfId,
  availableShelves,
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [spineColor, setSpineColor] = useState(SPINE_PALETTE[0].color);
  const [ribbonColor, setRibbonColor] = useState(SPINE_PALETTE[0].ribbon);
  const [note, setNote] = useState('');
  const [targetShelfId, setTargetShelfId] = useState(shelfId);

  useEffect(() => {
    if (open && item) {
      setTitle(item.title);
      setSpineColor(item.spineColor);
      setRibbonColor(item.ribbonColor);
      setNote(item.note);
      setTargetShelfId(shelfId);
    }
  }, [open, item, shelfId]);

  if (!open || !item) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(
      {
        title: title.trim() || item.title,
        spineColor,
        ribbonColor,
        note: note.trim(),
      },
      targetShelfId
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#1F2937]">Edit Book / Item</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
            aria-label="Close edit modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600">
              Spine / Card Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={22}
              placeholder="Short spine label (e.g. Manali)"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm font-medium text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600">
              Spine Color & Bookmark Ribbon
            </label>
            <div className="flex flex-wrap gap-2">
              {SPINE_PALETTE.map((swatch) => {
                const selected = spineColor === swatch.color;
                return (
                  <button
                    key={swatch.color}
                    type="button"
                    onClick={() => {
                      setSpineColor(swatch.color);
                      setRibbonColor(swatch.ribbon);
                    }}
                    title={swatch.name}
                    className={`relative h-9 w-9 overflow-hidden rounded-xl transition ${
                      selected ? 'scale-110 ring-2 ring-[#0EA5A4] ring-offset-2' : 'opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: swatch.color }}
                  >
                    <span
                      className="absolute right-1.5 bottom-0 h-3 w-2 rounded-t-sm"
                      style={{ backgroundColor: swatch.ribbon }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {availableShelves.length > 1 && (
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">Move to Shelf</label>
              <select
                value={targetShelfId}
                onChange={(e) => setTargetShelfId(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm font-medium text-[#1F2937] outline-none focus:border-[#0EA5A4]"
              >
                {availableShelves.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600">Personal Note</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Add a quick note or reminder..."
              className="w-full resize-none rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm text-[#1F2937] outline-none focus:border-[#0EA5A4] focus:bg-white"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onDelete();
              onClose();
            }}
            className="inline-flex items-center justify-center rounded-2xl bg-rose-50 px-3.5 py-2.5 text-rose-600 hover:bg-rose-100"
            aria-label="Delete item"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="submit"
            className="flex-1 rounded-2xl bg-[#0EA5A4] px-4 py-2.5 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
          >
            Save Changes
          </button>
        </div>
      </form>
    </div>
  );
};
