import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Clock,
  Globe2,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  LibraryItem,
  MediaType,
  OpenLibrary,
  SharedLibraryCard,
  Shelf,
  SyncDuration,
} from '../types';
import { Avatar } from '../components/Avatar';
import { MediaTypeIcon, mediaTypeLabel } from '../components/MediaBadge';
import { ContributeModal } from '../components/modals/ContributeModal';
import { EditItemModal } from '../components/modals/EditItemModal';
import { EditShelfModal } from '../components/modals/EditShelfModal';
import { ItemPlayerModal } from '../components/modals/ItemPlayerModal';
import { ShareModal } from '../components/modals/ShareModal';
import { SyncModal } from '../components/modals/SyncModal';
import { LibraryRoomStudio } from '../components/library/LibraryRoomStudio';

const MEDIA_FILTERS: Array<{ id: 'all' | MediaType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'reel', label: 'Reels' },
  { id: 'post', label: 'Posts' },
  { id: 'story', label: 'Stories' },
];

const DURATIONS: SyncDuration[] = ['24 Hours', '7 Days', 'Always'];

export const LibraryPage: React.FC = () => {
  const {
    state,
    dataHydrated,
    libraryView,
    setLibraryView,
    libraryScope,
    setLibraryScope,
    focusedShelfId,
    setFocusedShelfId,
    focusedOpenLibId,
    setFocusedOpenLibId,
    sharedPreview,
    clearSharedPreview,
    createShelf,
    renameShelf,
    updateLibraryItem,
    deleteLibraryItem,
    createOpenLibrary,
    setSyncGroupDuration,
    togglePauseSyncGroup,
    removeMemberFromSyncGroup,
    addMemberToSyncGroup,
    unsyncGroup,
    approvePendingItem,
    rejectPendingItem,
    removeOpenLibraryItem,
    saveItemToShelf,
  } = useApp();

  const me = state.currentUser;
  const [query, setQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<'all' | MediaType>('all');
  const [selectedSyncId, setSelectedSyncId] = useState(state.syncGroups[0]?.id ?? '');
  const [selectedBook, setSelectedBook] = useState<{
    shelfId: string;
    shelfName: string;
    item: LibraryItem;
    isOpenLib?: boolean;
    openLibId?: string;
  } | null>(null);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [renameShelfTarget, setRenameShelfTarget] = useState<{ id: string; name: string } | null>(null);
  const [editTarget, setEditTarget] = useState<{ shelfId: string; item: LibraryItem } | null>(null);
  const [playerTarget, setPlayerTarget] = useState<{
    shelfId: string;
    shelfName: string;
    item: LibraryItem;
    isOpenLib?: boolean;
  } | null>(null);
  const [shareCard, setShareCard] = useState<SharedLibraryCard | null>(null);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [manageSyncOpen, setManageSyncOpen] = useState(false);
  const [pendingDrawerLibId, setPendingDrawerLibId] = useState<string | null>(null);
  const [contributeTarget, setContributeTarget] = useState<OpenLibrary | null>(null);

  const activeSyncGroup =
    state.syncGroups.find((g) => g.id === selectedSyncId) ?? state.syncGroups[0] ?? null;

  useEffect(() => {
    if (focusedShelfId) {
      const el = document.getElementById(`shelf-anchor-${focusedShelfId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const timer = window.setTimeout(() => setFocusedShelfId(null), 1200);
      return () => window.clearTimeout(timer);
    }
  }, [focusedShelfId, setFocusedShelfId]);

  useEffect(() => {
    if (focusedOpenLibId) {
      setLibraryScope('open');
      setFocusedOpenLibId(null);
    }
  }, [focusedOpenLibId, setLibraryScope, setFocusedOpenLibId]);

  const activeShelves: Shelf[] = useMemo(() => {
    if (libraryScope === 'mine') return state.myShelves;
    if (libraryScope === 'synced') return activeSyncGroup?.shelves ?? [];
    return [];
  }, [libraryScope, state.myShelves, activeSyncGroup]);

  const filteredShelves = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeShelves.map((shelf) => ({
      ...shelf,
      items: shelf.items.filter((item) => {
        if (mediaFilter !== 'all' && item.mediaType !== mediaFilter) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          (item.fullTitle ?? '').toLowerCase().includes(q) ||
          item.note.toLowerCase().includes(q) ||
          shelf.name.toLowerCase().includes(q)
        );
      }),
    }));
  }, [activeShelves, mediaFilter, query]);

  const filteredOpenLibraries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.openLibraries.filter(
      (lib) =>
        !q ||
        lib.name.toLowerCase().includes(q) ||
        lib.topic.toLowerCase().includes(q) ||
        lib.description.toLowerCase().includes(q)
    );
  }, [state.openLibraries, query]);

  const pendingDrawerLib = state.openLibraries.find((l) => l.id === pendingDrawerLibId) ?? null;

  const primaryPairGroup = state.syncGroups[0] ?? null;

  const openShelfShare = (shelf: Shelf) => {
    setShareCard({
      kind: 'shelf',
      id: shelf.id,
      title: shelf.name,
      subtitle: `${shelf.items.length} curated items • Open in Virtual Room`,
      thumbnail: shelf.items[0]?.thumbnail ?? '',
      itemCount: shelf.items.length,
      shelfId: shelf.id,
      ownerLabel: `@${me?.username ?? 'morsiv'}`,
    });
  };

  const openItemShare = (shelfId: string, shelfName: string, item: LibraryItem) => {
    setShareCard({
      kind: 'book',
      id: item.id,
      title: item.title,
      subtitle: `${mediaTypeLabel(item.mediaType)} • Saved on ${shelfName}`,
      mediaType: item.mediaType,
      thumbnail: item.thumbnail,
      shelfId,
      ownerLabel: `@${item.authorUsername}`,
    });
  };

  // Render a single sunlit oak bookshelf in Virtual Room Mode
  const renderOakShelf = (
    shelfId: string,
    title: string,
    subtitle: string | undefined,
    items: LibraryItem[],
    isOpenLib?: boolean,
    openLib?: OpenLibrary
  ) => (
    <div key={shelfId} id={`shelf-anchor-${shelfId}`} className="relative">
      {/* Top plaque row */}
      <div className="mb-2 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <div className="brass-plaque inline-flex items-center gap-1.5 rounded-md px-3 py-1">
            <span className="font-serif text-[13px] font-bold tracking-wide">{title}</span>
            {subtitle && (
              <span className="hidden text-[10px] font-semibold opacity-75 sm:inline">
                • {subtitle}
              </span>
            )}
          </div>
          {!isOpenLib && (
            <button
              type="button"
              onClick={() => setRenameShelfTarget({ id: shelfId, name: title })}
              className="rounded-full bg-white/75 p-1.5 text-slate-600 shadow-xs hover:bg-white"
              aria-label={`Rename ${title}`}
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
        </div>

        {!isOpenLib ? (
          <button
            type="button"
            onClick={() =>
              openShelfShare({
                id: shelfId,
                name: title,
                items,
                ownerId: me?.id ?? '',
              })
            }
            className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-[#1F2937] shadow-xs hover:bg-white"
          >
            <Send className="h-3 w-3" />
            Share
          </button>
        ) : (
          openLib && (
            <button
              type="button"
              onClick={() => setContributeTarget(openLib)}
              className="inline-flex items-center gap-1 rounded-full bg-[#0EA5A4] px-2.5 py-1 text-[11px] font-bold text-white shadow-xs"
            >
              <Plus className="h-3 w-3" />
              Add
            </button>
          )
        )}
      </div>

      {/* Books recess & spines */}
      <div className="oak-recess relative rounded-t-2xl px-3 pt-5">
        {items.length === 0 ? (
          <div className="flex h-[132px] items-center justify-center text-xs font-medium text-[#7A5E3E]/80">
            Empty shelf — save a Reel, Post, or Story here
          </div>
        ) : (
          <div className="flex items-end gap-2.5 overflow-x-auto pb-0.5 no-scrollbar">
            {items.map((item, idx) => {
              const isSelected = selectedBook?.item.id === item.id;
              const heights = ['h-[152px]', 'h-[138px]', 'h-[160px]', 'h-[144px]'];
              const widths = ['w-[56px]', 'w-[52px]', 'w-[58px]', 'w-[54px]'];
              const hCls = heights[idx % heights.length];
              const wCls = widths[idx % widths.length];

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setSelectedBook({
                      shelfId,
                      shelfName: title,
                      item,
                      isOpenLib,
                      openLibId: openLib?.id,
                    })
                  }
                  className={`book-spine relative flex shrink-0 flex-col items-center justify-between overflow-hidden rounded-t-md rounded-b-[2px] px-1 pt-2.5 pb-4 text-white ${hCls} ${wCls} ${
                    isSelected ? 'book-spine-selected z-10' : ''
                  }`}
                  style={{ backgroundColor: item.spineColor }}
                >
                  {/* Decorative spine grooves */}
                  <span className="pointer-events-none absolute top-9 right-1 left-1 h-[1px] bg-white/25" />
                  <span className="pointer-events-none absolute right-1 bottom-7 left-1 h-[1px] bg-white/25" />

                  {/* (a) Top media-type icon */}
                  <span className="relative z-10 flex h-5 w-5 items-center justify-center rounded-full bg-white/20 backdrop-blur-xs">
                    <MediaTypeIcon type={item.mediaType} className="h-3 w-3 text-white" />
                  </span>

                  {/* (b) Crisp vertical white spine title */}
                  <span className="vertical-spine-text relative z-10 my-1 max-h-[78px] overflow-hidden text-[12px] font-bold tracking-wide text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
                    {item.title}
                  </span>

                  {/* (c) Color-coded bookmark ribbon */}
                  <span
                    className="pointer-events-none absolute right-2 bottom-0 h-5 w-2.5 rounded-t-[2px] shadow-xs"
                    style={{
                      backgroundColor: item.ribbonColor,
                      clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)',
                    }}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Warm oak plank */}
      <div className="oak-plank h-5 w-full rounded-md" />
      <div className="mx-3 h-2 rounded-b-lg bg-[#6E4D29]/12 blur-[2px]" />
    </div>
  );

  // Render a single Simple Mode shelf card matching reference screen 3
  const renderSimpleShelfCard = (shelf: Shelf) => (
    <section
      key={shelf.id}
      id={`shelf-anchor-${shelf.id}`}
      className="rounded-3xl bg-[#F4F5F7] p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="truncate text-[17px] font-extrabold text-[#1F2937]">{shelf.name}</h3>
          <button
            type="button"
            onClick={() => setRenameShelfTarget({ id: shelf.id, name: shelf.name })}
            className="rounded-full p-1 text-slate-400 hover:bg-white hover:text-slate-600"
            aria-label={`Rename ${shelf.name}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => openShelfShare(shelf)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#1F2937] shadow-xs transition hover:bg-slate-50"
        >
          <Send className="h-3.5 w-3.5" />
          Share
        </button>
      </div>

      {shelf.items.length === 0 ? (
        <div className="rounded-2xl bg-white/70 py-8 text-center text-xs text-slate-400">
          No items match this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5">
          {shelf.items.map((item) => (
            <div
              key={item.id}
              onClick={() =>
                setPlayerTarget({ shelfId: shelf.id, shelfName: shelf.name, item })
              }
              role="button"
              tabIndex={0}
              onKeyDown={(e) =>
                e.key === 'Enter' &&
                setPlayerTarget({ shelfId: shelf.id, shelfName: shelf.name, item })
              }
              className="group relative aspect-[3/4] overflow-hidden rounded-2xl bg-slate-200 shadow-xs transition active:scale-[0.97]"
            >
              <img
                src={item.thumbnail}
                alt={item.title}
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/70 via-slate-900/10 to-slate-900/20" />

              {/* Top-left media badge */}
              <span className="absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/65 text-white backdrop-blur-xs">
                <MediaTypeIcon type={item.mediaType} className="h-3 w-3" />
              </span>

              {/* Top-right edit button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditTarget({ shelfId: shelf.id, item });
                }}
                className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-white/85 text-[#1F2937] shadow-xs backdrop-blur-xs hover:bg-white"
                aria-label={`Edit ${item.title}`}
              >
                <Pencil className="h-3 w-3" />
              </button>

              {/* Center-bottom readable title */}
              <span className="absolute right-1.5 bottom-10 left-1.5 truncate text-center text-[12px] font-bold text-white drop-shadow">
                {item.title}
              </span>

              {/* Bottom-right white circular Share icon */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openItemShare(shelf.id, shelf.name, item);
                }}
                className="absolute right-2 bottom-2 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#1F2937] shadow-sm transition hover:scale-105"
                aria-label={`Share ${item.title}`}
              >
                <Send className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div
      className={`min-h-full transition-colors ${
        libraryView === 'room' ? 'library-wall' : 'bg-white'
      } ${selectedBook && libraryView === 'room' ? 'pb-[240px]' : 'pb-28'}`}
    >
      {/* Top sticky controls */}
      <div
        className={`sticky top-0 z-20 px-4 pt-4 pb-2.5 backdrop-blur-md ${
          libraryView === 'room' ? 'bg-[#FBF8F3]/88' : 'bg-white/95'
        }`}
      >
        {/* View toggle matching reference screen 3 */}
        <div className="grid grid-cols-2 rounded-full bg-[#F4F5F7] p-1">
          <button
            id="toggle-simple-mode"
            type="button"
            onClick={() => {
              setLibraryView('simple');
              setSelectedBook(null);
            }}
            className={`rounded-full py-2.5 text-[14px] font-bold transition ${
              libraryView === 'simple'
                ? 'bg-[#0EA5A4] text-white shadow-sm'
                : 'text-[#1F2937] hover:text-[#0EA5A4]'
            }`}
          >
            Simple
          </button>
          <button
            id="toggle-virtual-room"
            type="button"
            onClick={() => setLibraryView('room')}
            className={`rounded-full py-2.5 text-[14px] font-bold transition ${
              libraryView === 'room'
                ? 'bg-[#0EA5A4] text-white shadow-sm'
                : 'text-[#1F2937] hover:text-[#0EA5A4]'
            }`}
          >
            Virtual Room
          </button>
        </div>

        {/* Scope sub-tabs + Create button */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-full bg-[#F4F5F7] p-1">
            {[
              { id: 'mine' as const, label: 'My Library' },
              { id: 'synced' as const, label: 'Synced' },
              { id: 'open' as const, label: 'Open' },
            ].map((tab) => {
              const active = libraryScope === tab.id;
              const pendingTotal =
                tab.id === 'open'
                  ? state.openLibraries.reduce((sum, l) => sum + l.pendingItems.length, 0)
                  : 0;
              return (
                <button
                  key={tab.id}
                  id={`scope-tab-${tab.id}`}
                  type="button"
                  onClick={() => {
                    setLibraryScope(tab.id);
                    setSelectedBook(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-bold transition ${
                    active ? 'bg-white text-[#0EA5A4] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {tab.label}
                  {pendingTotal > 0 && (
                    <span className="rounded-full bg-[#E07A5F] px-1.5 py-0.2 text-[10px] font-bold text-white">
                      {pendingTotal}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            id="btn-create-library"
            type="button"
            onClick={() => {
              setRenameShelfTarget(null);
              setShowCreateModal(true);
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1F2937] px-3.5 py-2 text-[12px] font-bold text-white shadow-xs transition active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            Create
          </button>
        </div>
      </div>

      {/* Main content area */}
      <div className="space-y-4 px-4 pt-1">
        {/* Search bar & filter pills (Simple mode, or quick search in Open) */}
        {(libraryView === 'simple' || libraryScope === 'open') && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 rounded-full bg-[#F4F5F7] px-4 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  libraryScope === 'open'
                    ? 'Search open libraries by topic...'
                    : 'Search reels, posts, stories...'
                }
                className="w-full bg-transparent text-[13.5px] text-[#1F2937] placeholder:text-slate-400 outline-none"
              />
            </div>

            {libraryScope !== 'open' && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {MEDIA_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setMediaFilter(f.id)}
                    className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition ${
                      mediaFilter === f.id
                        ? 'bg-[#0EA5A4] text-white'
                        : 'bg-[#F4F5F7] text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Library Sync Summary Card (matches reference screen 3 in My Library Simple mode) */}
        {libraryScope === 'mine' && libraryView === 'simple' && primaryPairGroup && me && (
          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5">
                  <Avatar
                    initial={me.initial}
                    bg={me.avatarBg}
                    ink={me.avatarInk}
                    photoUrl={me.photoUrl}
                    size="sm"
                  />
                  <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" />
                  {(() => {
                    const peerId = primaryPairGroup.memberIds.find((id) => id !== me.id);
                    const peer = state.users.find((u) => u.id === peerId);
                    return (
                      <Avatar
                        initial={peer?.initial ?? 'S'}
                        bg={peer?.avatarBg ?? '#E6F6F6'}
                        ink={peer?.avatarInk ?? '#0B6362'}
                        photoUrl={peer?.photoUrl}
                        size="sm"
                      />
                    );
                  })()}
                </div>
                <div className="leading-tight">
                  <p className="text-[14px] font-extrabold text-[#1F2937]">{primaryPairGroup.name}</p>
                  <p className="text-[12px] font-medium text-slate-500">
                    {primaryPairGroup.paused
                      ? 'Paused'
                      : `Synced • ${primaryPairGroup.duration}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLibraryScope('synced')}
                className="rounded-full bg-[#F4F5F7] px-3.5 py-1.5 text-[12px] font-bold text-[#1F2937] hover:bg-slate-200"
              >
                Manage
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSyncModal(true)}
                className="rounded-full bg-[#0EA5A4] px-3.5 py-2 text-[12px] font-bold text-white shadow-xs"
              >
                + Sync Friend
              </button>
              {DURATIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSyncGroupDuration(primaryPairGroup.id, d)}
                  className={`rounded-full px-3 py-2 text-[12px] font-semibold transition ${
                    primaryPairGroup.duration === d && !primaryPairGroup.paused
                      ? 'bg-[#E6F6F6] text-[#0B8786] ring-1 ring-[#0EA5A4]/30'
                      : 'bg-[#F4F5F7] text-[#1F2937]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Synced Sub-Tab Controls (Multi-Person Library Sync) */}
        {libraryScope === 'synced' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {state.syncGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setSelectedSyncId(g.id);
                    setSelectedBook(null);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-bold transition ${
                    activeSyncGroup?.id === g.id
                      ? 'bg-[#0EA5A4] text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-[#1F2937]'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  {g.name}
                  <span className="opacity-80">• {g.memberIds.length}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowSyncModal(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E6F6F6] px-3.5 py-2 text-[12px] font-bold text-[#0B8786]"
              >
                <Plus className="h-3.5 w-3.5" />
                New Sync
              </button>
            </div>

            {activeSyncGroup && (
              <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-[15px] font-extrabold text-[#1F2937]">
                        {activeSyncGroup.name}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          activeSyncGroup.paused
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {activeSyncGroup.paused ? 'Paused' : activeSyncGroup.permission}
                      </span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-slate-500">
                      <Clock className="h-3 w-3" />
                      {activeSyncGroup.memberIds.length} people • {activeSyncGroup.duration}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setManageSyncOpen((o) => !o)}
                    className="rounded-full bg-[#F4F5F7] px-3 py-1.5 text-[11px] font-bold text-[#1F2937]"
                  >
                    {manageSyncOpen ? 'Done' : 'Members'}
                  </button>
                </div>

                {/* Member avatars */}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex -space-x-2">
                    {activeSyncGroup.memberIds.map((uid) => {
                      const u =
                        uid === me?.id
                          ? me
                          : state.users.find((x) => x.id === uid);
                      if (!u) return null;
                      return (
                        <Avatar
                          key={uid}
                          initial={u.initial}
                          bg={u.avatarBg}
                          ink={u.avatarInk}
                          photoUrl={u.photoUrl}
                          size="sm"
                          ring
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => togglePauseSyncGroup(activeSyncGroup.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F4F5F7] px-3 py-1.5 text-[11px] font-bold text-[#1F2937]"
                    >
                      {activeSyncGroup.paused ? (
                        <>
                          <Play className="h-3 w-3" /> Resume
                        </>
                      ) : (
                        <>
                          <Pause className="h-3 w-3" /> Pause
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => unsyncGroup(activeSyncGroup.id)}
                      className="rounded-full bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-600"
                    >
                      Unsync
                    </button>
                  </div>
                </div>

                {manageSyncOpen && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <p className="mb-2 text-[11px] font-bold text-slate-500">
                      Add or remove synced friends
                    </p>
                    <div className="space-y-1.5">
                      {state.users
                        .filter((u) => u.isFriend)
                        .map((u) => {
                          const inGroup = activeSyncGroup.memberIds.includes(u.id);
                          return (
                            <div
                              key={u.id}
                              className="flex items-center justify-between rounded-2xl bg-[#F4F5F7] px-3 py-1.5"
                            >
                              <div className="flex items-center gap-2">
                                <Avatar initial={u.initial} bg={u.avatarBg} ink={u.avatarInk} size="xs" />
                                <span className="text-xs font-bold text-[#1F2937]">
                                  {u.name} <span className="font-normal text-slate-500">@{u.username}</span>
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  inGroup
                                    ? removeMemberFromSyncGroup(activeSyncGroup.id, u.id)
                                    : addMemberToSyncGroup(activeSyncGroup.id, u.id)
                                }
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
                                  inGroup
                                    ? 'bg-rose-50 text-rose-600'
                                    : 'bg-[#0EA5A4] text-white'
                                }`}
                              >
                                {inGroup ? (
                                  <>
                                    <UserMinus className="h-3 w-3" /> Remove
                                  </>
                                ) : (
                                  <>
                                    <UserPlus className="h-3 w-3" /> Add
                                  </>
                                )}
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* MY LIBRARY & SYNCED SHELVES */}
        {libraryScope !== 'open' && (
          <div className={libraryView === 'room' ? 'space-y-6 pt-1' : 'space-y-4'}>
            {libraryScope === 'mine' && libraryView === 'room' && (
              <LibraryRoomStudio />
            )}
            {libraryView === 'room' && (
              <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-[#7A5E3E]">
                <span>Sunlit Oak Room • Tap any book spine to inspect</span>
                <span>{filteredShelves.length} shelves</span>
              </div>
            )}

            {!dataHydrated ? (
              <div className="space-y-3">
                {[1, 2].map((k) => (
                  <div
                    key={k}
                    className="h-36 animate-pulse rounded-3xl bg-[#F4F5F7] dark:bg-slate-800"
                  />
                ))}
              </div>
            ) : filteredShelves.length === 0 ? (
              <div className="rounded-3xl bg-[#F4F5F7] p-8 text-center dark:bg-slate-900">
                <p className="text-sm font-bold text-[#1F2937] dark:text-white">
                  {libraryScope === 'mine' ? 'No personal shelves yet' : 'No synced shelves yet'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {libraryScope === 'mine'
                    ? 'Organize your saved Reels, Posts & Stories across Simple and Virtual Room modes.'
                    : 'Sync shelves with 1 or more friends to co-curate live.'}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    libraryScope === 'mine' ? setShowCreateModal(true) : setShowSyncModal(true)
                  }
                  className="mt-4 rounded-full bg-[#0EA5A4] px-5 py-2.5 text-xs font-bold text-white"
                >
                  {libraryScope === 'mine' ? '+ Create your first shelf' : '+ Start Library Sync'}
                </button>
              </div>
            ) : libraryView === 'simple' ? (
              filteredShelves.map(renderSimpleShelfCard)
            ) : (
              filteredShelves.map((shelf) =>
                renderOakShelf(shelf.id, shelf.name, shelf.plaqueSubtitle, shelf.items)
              )
            )}
          </div>
        )}

        {/* OPEN LIBRARIES SUB-TAB */}
        {libraryScope === 'open' && (
          <div className={libraryView === 'room' ? 'space-y-6' : 'space-y-4'}>
            {filteredOpenLibraries.length === 0 ? (
              <div className="rounded-3xl bg-[#F4F5F7] p-8 text-center">
                <p className="text-sm font-bold text-[#1F2937]">No open libraries yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Start a public topic library with Owner Approval or Open for All contributions.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="mt-4 rounded-full bg-[#0EA5A4] px-5 py-2.5 text-xs font-bold text-white"
                >
                  + Create Open Library
                </button>
              </div>
            ) : (
              filteredOpenLibraries.map((lib) => {
                const isOwner = lib.ownerId === me?.id;
              return libraryView === 'room' ? (
                <div key={lib.id} className="space-y-2">
                  <div className="flex items-center justify-between px-1 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-2.5 py-1 font-bold text-[#1F2937] shadow-xs">
                      <Globe2 className="h-3 w-3 text-[#0EA5A4]" />
                      {lib.mode === 'approval_required' ? 'Owner Approval Required' : 'Open for All'}
                    </span>
                    {lib.pendingItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPendingDrawerLibId(lib.id)}
                        className="rounded-full bg-[#E07A5F] px-2.5 py-1 font-bold text-white shadow-xs"
                      >
                        Pending Approvals ({lib.pendingItems.length})
                      </button>
                    )}
                  </div>
                  {renderOakShelf(lib.id, lib.name, lib.topic, lib.items, true, lib)}
                </div>
              ) : (
                <section
                  key={lib.id}
                  className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs"
                >
                  <div className="relative h-28 w-full overflow-hidden bg-slate-200">
                    <img
                      src={lib.coverImage}
                      alt={lib.name}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/20 to-transparent" />
                    <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold backdrop-blur-md ${
                          lib.mode === 'approval_required'
                            ? 'bg-amber-400/95 text-[#3D2B0D]'
                            : 'bg-emerald-500/90 text-white'
                        }`}
                      >
                        {lib.mode === 'approval_required' ? (
                          <ShieldCheck className="h-3 w-3" />
                        ) : (
                          <Globe2 className="h-3 w-3" />
                        )}
                        {lib.mode === 'approval_required' ? 'Approval Required' : 'Open for All'}
                      </span>

                      <span className="rounded-full bg-slate-900/60 px-2.5 py-1 text-[10.5px] font-bold text-white backdrop-blur-md">
                        {lib.contributorsCount} contributors
                      </span>
                    </div>

                    <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end justify-between text-white">
                      <div className="min-w-0">
                        <h3 className="truncate text-[16px] font-extrabold">{lib.name}</h3>
                        <p className="truncate text-[11px] text-white/85">
                          {lib.topic} • by @{lib.ownerUsername}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setContributeTarget(lib)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0EA5A4] px-3 py-1.5 text-[11px] font-bold text-white shadow-sm"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Contribute
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <p className="line-clamp-1 text-xs text-slate-500">{lib.description}</p>
                      {lib.pendingItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPendingDrawerLibId(lib.id)}
                          className="shrink-0 rounded-full bg-[#E07A5F]/15 px-3 py-1 text-[11px] font-bold text-[#C2573C] ring-1 ring-[#E07A5F]/35"
                        >
                          Pending Approvals ({lib.pendingItems.length})
                        </button>
                      )}
                    </div>

                    {lib.items.length === 0 ? (
                      <p className="rounded-2xl bg-[#F4F5F7] py-6 text-center text-xs text-slate-400">
                        No public items yet — tap Contribute to add the first!
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {lib.items.map((item) => (
                          <div
                            key={item.id}
                            onClick={() =>
                              setPlayerTarget({
                                shelfId: lib.id,
                                shelfName: lib.name,
                                item,
                                isOpenLib: true,
                              })
                            }
                            role="button"
                            tabIndex={0}
                            className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-slate-200"
                          >
                            <img
                              src={item.thumbnail}
                              alt={item.title}
                              className="h-full w-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 to-transparent" />
                            <span className="absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/65 text-white">
                              <MediaTypeIcon type={item.mediaType} className="h-2.5 w-2.5" />
                            </span>
                            {(isOwner || lib.mode === 'open_for_all') && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeOpenLibraryItem(lib.id, item.id);
                                }}
                                className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white/90 text-rose-600 shadow-xs"
                                aria-label="Remove item"
                                title="Moderate / Remove"
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                              </button>
                            )}
                            <span className="absolute right-1.5 bottom-2 left-1.5 truncate text-center text-[11px] font-bold text-white drop-shadow">
                              {item.title}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              );
            }))}
          </div>
        )}
      </div>

      {/* Docked Virtual Room Book Preview Card cleanly ABOVE bottom nav bar */}
      {libraryView === 'room' && selectedBook && (
        <div className="fixed right-0 bottom-[88px] left-0 z-30 mx-auto max-w-md px-3 sm:bottom-[102px] animate-slide-up">
          <div className="flex items-center gap-3 rounded-3xl border border-[#D6B38C]/70 bg-white p-3 shadow-[0_18px_40px_-10px_rgba(31,41,55,0.34)]">
            <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-2xl bg-slate-200">
              <img
                src={selectedBook.item.thumbnail}
                alt={selectedBook.item.title}
                className="h-full w-full object-cover"
              />
              <span className="absolute top-1 left-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/70 text-white">
                <MediaTypeIcon type={selectedBook.item.mediaType} className="h-2.5 w-2.5" />
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[10.5px] font-bold uppercase tracking-wide text-[#0EA5A4]">
                  {mediaTypeLabel(selectedBook.item.mediaType)} • {selectedBook.shelfName}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedBook(null)}
                  className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100"
                  aria-label="Dismiss preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <h4 className="truncate text-[15px] font-extrabold text-[#1F2937]">
                {selectedBook.item.fullTitle ?? selectedBook.item.title}
              </h4>
              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPlayerTarget({
                      shelfId: selectedBook.shelfId,
                      shelfName: selectedBook.shelfName,
                      item: selectedBook.item,
                      isOpenLib: selectedBook.isOpenLib,
                    })
                  }
                  className="rounded-full bg-[#0EA5A4] px-3 py-1.5 text-[11px] font-bold text-white"
                >
                  Open & Watch
                </button>
                {!selectedBook.isOpenLib && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditTarget({
                        shelfId: selectedBook.shelfId,
                        item: selectedBook.item,
                      })
                    }
                    className="rounded-full bg-[#F4F5F7] px-2.5 py-1.5 text-[11px] font-bold text-[#1F2937]"
                  >
                    Rename / Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    openItemShare(
                      selectedBook.shelfId,
                      selectedBook.shelfName,
                      selectedBook.item
                    )
                  }
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F4F5F7] text-[#1F2937]"
                  aria-label="Share book"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pending Approvals Drawer for Open Libraries */}
      {pendingDrawerLib && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs animate-fade-in"
          onClick={() => setPendingDrawerLibId(null)}
        >
          <div
            className="flex max-h-[70vh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#1F2937]">Pending Approvals</h2>
                <p className="text-xs text-slate-500">
                  {pendingDrawerLib.name} • {pendingDrawerLib.pendingItems.length} waiting
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingDrawerLibId(null)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto">
              {pendingDrawerLib.pendingItems.length === 0 ? (
                <p className="py-8 text-center text-xs font-medium text-slate-400">
                  All caught up — no pending submissions!
                </p>
              ) : (
                pendingDrawerLib.pendingItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-[#FBF8F3] p-2.5"
                  >
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      className="h-16 w-14 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#1F2937]">
                        {item.fullTitle ?? item.title}
                      </p>
                      <p className="text-[11px] font-medium text-[#0EA5A4]">
                        {item.submittedBy ?? `@${item.authorUsername}`} • {item.createdAt}
                      </p>
                      {item.note && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">{item.note}</p>
                      )}
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => approvePendingItem(pendingDrawerLib.id, item.id)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#0EA5A4] px-3 py-1 text-[11px] font-bold text-white"
                        >
                          <Check className="h-3 w-3" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectPendingItem(pendingDrawerLib.id, item.id)}
                          className="rounded-full bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-600"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <ItemPlayerModal
        item={playerTarget?.item ?? null}
        shelfName={playerTarget?.shelfName}
        onClose={() => setPlayerTarget(null)}
        onEdit={
          playerTarget && !playerTarget.isOpenLib
            ? () => {
                setEditTarget({ shelfId: playerTarget.shelfId, item: playerTarget.item });
                setPlayerTarget(null);
              }
            : undefined
        }
        onShare={
          playerTarget
            ? () => {
                openItemShare(playerTarget.shelfId, playerTarget.shelfName, playerTarget.item);
                setPlayerTarget(null);
              }
            : undefined
        }
      />

      <EditItemModal
        open={Boolean(editTarget)}
        item={editTarget?.item ?? null}
        shelfId={editTarget?.shelfId ?? ''}
        availableShelves={activeShelves}
        onClose={() => setEditTarget(null)}
        onSave={(patch, moveToShelfId) => {
          if (!editTarget) return;
          updateLibraryItem(editTarget.shelfId, editTarget.item.id, patch, moveToShelfId);
          setSelectedBook((prev) =>
            prev?.item.id === editTarget.item.id
              ? { ...prev, shelfId: moveToShelfId, item: { ...prev.item, ...patch } }
              : prev
          );
        }}
        onDelete={() => {
          if (!editTarget) return;
          deleteLibraryItem(editTarget.shelfId, editTarget.item.id);
          setSelectedBook(null);
        }}
      />

      <EditShelfModal
        open={showCreateModal || Boolean(renameShelfTarget)}
        onClose={() => {
          setShowCreateModal(false);
          setRenameShelfTarget(null);
        }}
        onCreatePersonalShelf={(name, sub) => {
          createShelf(name, sub);
          setLibraryScope('mine');
        }}
        onCreateOpenLibrary={(opts) => {
          createOpenLibrary(opts);
          setLibraryScope('open');
        }}
        renameShelfTarget={renameShelfTarget}
        onRenameShelf={renameShelf}
      />

      <ShareModal card={shareCard} onClose={() => setShareCard(null)} />

      <SyncModal
        open={showSyncModal}
        onClose={() => setShowSyncModal(false)}
        onCreated={(id) => {
          setSelectedSyncId(id);
          setLibraryScope('synced');
        }}
      />

      <ContributeModal
        library={contributeTarget}
        authorUsername={me?.username ?? 'member'}
        onClose={() => setContributeTarget(null)}
        onSubmit={(payload) => {
          if (!contributeTarget) return;
          void saveItemToShelf(
            { kind: 'open', openLibraryId: contributeTarget.id },
            payload
          );
        }}
      />

      {/* Deep-Link Shared Shelf / Book Preview Modal */}
      {sharedPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm animate-fade-in"
          onClick={clearSharedPreview}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-full bg-[#E6F6F6] px-2.5 py-1 text-[10.5px] font-bold text-[#0EA5A4]">
                Shared via Morsiv Link
              </span>
              <button
                type="button"
                onClick={clearSharedPreview}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {sharedPreview.item ? (
              <div>
                <img
                  src={sharedPreview.item.thumbnail}
                  alt={sharedPreview.item.title}
                  className="h-52 w-full rounded-2xl object-cover"
                />
                <h3 className="mt-3 text-lg font-extrabold text-[#1F2937]">
                  {sharedPreview.item.fullTitle ?? sharedPreview.item.title}
                </h3>
                <p className="text-xs font-medium text-[#0EA5A4]">
                  {mediaTypeLabel(sharedPreview.item.mediaType)} • @{sharedPreview.item.authorUsername}
                </p>
                {sharedPreview.item.note && (
                  <p className="mt-2 rounded-2xl bg-[#FBF8F3] p-3 text-xs text-slate-600">
                    {sharedPreview.item.note}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (sharedPreview.item && sharedPreview.shelf) {
                      setPlayerTarget({
                        shelfId: sharedPreview.shelf.id,
                        shelfName: sharedPreview.shelf.name,
                        item: sharedPreview.item,
                        isOpenLib: true,
                      });
                    }
                    clearSharedPreview();
                  }}
                  className="mt-4 w-full rounded-2xl bg-[#0EA5A4] py-2.5 text-sm font-bold text-white"
                >
                  Open &amp; Watch
                </button>
              </div>
            ) : sharedPreview.shelf ? (
              <div>
                <h3 className="text-lg font-extrabold text-[#1F2937]">
                  {sharedPreview.shelf.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {sharedPreview.shelf.items.length} curated item
                  {sharedPreview.shelf.items.length === 1 ? '' : 's'}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {sharedPreview.shelf.items.slice(0, 6).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPlayerTarget({
                          shelfId: sharedPreview.shelf!.id,
                          shelfName: sharedPreview.shelf!.name,
                          item,
                          isOpenLib: true,
                        });
                        clearSharedPreview();
                      }}
                      className="relative aspect-[3/4] overflow-hidden rounded-xl bg-slate-200"
                    >
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
