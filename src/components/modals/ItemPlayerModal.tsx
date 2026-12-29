import React, { useState } from 'react';
import {
  Bookmark,
  Heart,
  Pause,
  Pencil,
  Play,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { LibraryItem } from '../../types';
import { MediaTypeIcon, mediaTypeLabel } from '../MediaBadge';

interface ItemPlayerModalProps {
  item: LibraryItem | null;
  shelfName?: string;
  onClose: () => void;
  onEdit?: () => void;
  onShare?: () => void;
}

export const ItemPlayerModal: React.FC<ItemPlayerModalProps> = ({
  item,
  shelfName,
  onClose,
  onEdit,
  onShare,
}) => {
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [liked, setLiked] = useState(false);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[88vh] w-full max-w-[400px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative aspect-[4/5] w-full overflow-hidden bg-slate-100">
          {item.videoUrl ? (
            <video
              src={item.videoUrl}
              poster={item.thumbnail}
              controls
              autoPlay
              muted={muted}
              playsInline
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src={item.thumbnail}
              alt={item.fullTitle ?? item.title}
              className={`h-full w-full object-cover transition-transform duration-700 ${
                item.mediaType === 'reel' && playing ? 'scale-105' : 'scale-100'
              }`}
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/10 to-slate-900/35" />

          {/* Top Bar */}
          <div className="absolute top-3 right-3 left-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
              <MediaTypeIcon type={item.mediaType} className="h-3.5 w-3.5" />
              {mediaTypeLabel(item.mediaType)}
              {item.duration ? ` • ${item.duration}` : ''}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-slate-900/55 p-2 text-white backdrop-blur-md hover:bg-slate-900/75"
              aria-label="Close player"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Center play button for reels */}
          {item.mediaType === 'reel' && (
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="absolute top-1/2 left-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#1F2937] shadow-lg transition hover:scale-105"
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause className="h-6 w-6 fill-current" /> : <Play className="h-6 w-6 translate-x-0.5 fill-current" />}
            </button>
          )}

          {/* Bottom info overlay */}
          <div className="absolute right-4 bottom-4 left-4 text-white">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white/80">
                  @{item.authorUsername}
                  {shelfName ? ` • ${shelfName}` : ''}
                </p>
                <h3 className="truncate text-lg font-extrabold leading-tight">
                  {item.fullTitle ?? item.title}
                </h3>
                <p className="mt-0.5 text-xs text-white/80">Spine title: “{item.title}”</p>
              </div>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="shrink-0 rounded-full bg-slate-900/55 p-2 text-white backdrop-blur-md"
                aria-label="Toggle sound"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
            {item.mediaType === 'reel' && (
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/30">
                <div
                  className={`h-full rounded-full bg-[#0EA5A4] transition-all duration-700 ${
                    playing ? 'w-2/3' : 'w-1/3'
                  }`}
                />
              </div>
            )}
          </div>
        </div>

        {/* Personal note & actions */}
        <div className="p-4">
          {item.note && (
            <div className="mb-3 flex items-start gap-2 rounded-2xl bg-[#FBF8F3] p-3 text-xs text-slate-700">
              <Bookmark className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0EA5A4]" />
              <p>{item.note}</p>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLiked((l) => !l)}
              className={`flex items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-bold transition ${
                liked ? 'bg-rose-50 text-rose-600' : 'bg-[#F4F5F7] text-slate-700'
              }`}
            >
              <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
              {liked ? 'Liked' : 'Like'}
            </button>
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#F4F5F7] px-3.5 py-2.5 text-xs font-bold text-[#1F2937] hover:bg-slate-200"
              >
                <Pencil className="h-3.5 w-3.5" />
                Rename / Edit
              </button>
            )}
            {onShare && (
              <button
                type="button"
                onClick={onShare}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#0EA5A4] px-3.5 py-2.5 text-xs font-bold text-white"
              >
                <Send className="h-3.5 w-3.5" />
                Share
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
