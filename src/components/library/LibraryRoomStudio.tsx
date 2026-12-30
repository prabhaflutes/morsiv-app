import React, { useEffect, useState } from 'react';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  List,
  Palette,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ROOM_THEME_PRESETS } from '../../services/libraryService';
import { Library3DScene } from './Library3DScene';
import { AudienceModal } from '../modals/AudienceModal';
import { SafeImage } from '../SafeImage';
import type {
  LibraryItem,
  LibraryRoom,
  RoomShelf,
  RoomTheme,
  ShelfWall,
  Visibility,
  WoodStyle,
} from '../../types';

const SPINE_COLORS = ['#0EA5A4', '#E07A5F', '#7A9A7E', '#3B82F6', '#8B5CF6', '#D97706', '#334155'];
const RIBBON_COLORS = ['#EAB308', '#F43F5E', '#10B981', '#F8FAFC', '#38BDF8'];

export const LibraryRoomStudio: React.FC = () => {
  const {
    state,
    createRoom,
    updateRoom,
    deleteRoom,
    addShelfInRoom,
    addItemInRoomShelf,
    showToast,
  } = useApp();

  const rooms = state.libraryRooms;
  const [activeRoomId, setActiveRoomId] = useState<string>(rooms[0]?.id ?? '');
  const [mode3D, setMode3D] = useState(true);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [selectedShelfId, setSelectedShelfId] = useState<string | null>(null);

  // Modals
  const [newRoomOpen, setNewRoomOpen] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomTheme, setRoomTheme] = useState<RoomTheme>('warm-wood');
  const [roomVis, setRoomVis] = useState<Visibility>('public');
  const [roomAllowed, setRoomAllowed] = useState<string[]>([]);
  const [audienceOpen, setAudienceOpen] = useState(false);

  const [addShelfOpen, setAddShelfOpen] = useState(false);
  const [shelfName, setShelfName] = useState('');
  const [shelfWall, setShelfWall] = useState<ShelfWall>('back');
  const [shelfRows, setShelfRows] = useState(3);
  const [shelfWood, setShelfWood] = useState<WoodStyle>('oak');

  const [addItemOpen, setAddItemOpen] = useState(false);
  const [itemTitle, setItemTitle] = useState('');
  const [itemNote, setItemNote] = useState('');
  const [itemThumb, setItemThumb] = useState('');
  const [itemSpine, setItemSpine] = useState(SPINE_COLORS[0]);
  const [pickedPostId, setPickedPostId] = useState<string | null>(null);

  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);

  useEffect(() => {
    if (!rooms.some((r) => r.id === activeRoomId)) {
      setActiveRoomId(rooms[0]?.id ?? '');
    }
  }, [rooms, activeRoomId]);

  const activeRoom: LibraryRoom | null =
    rooms.find((r) => r.id === activeRoomId) ?? rooms[0] ?? null;

  const activeShelf: RoomShelf | null =
    activeRoom?.shelves.find((s) => s.id === selectedShelfId) ??
    activeRoom?.shelves[0] ??
    null;

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    const created = await createRoom({
      name: roomName.trim(),
      theme: roomTheme,
      visibility: roomVis,
      allowedUids: roomAllowed,
    });
    if (created) {
      setActiveRoomId(created.id);
      setRoomName('');
      setRoomAllowed([]);
      setNewRoomOpen(false);
    }
  };

  const handleAddShelf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !shelfName.trim()) return;
    await addShelfInRoom(activeRoom.id, {
      name: shelfName.trim(),
      wall: shelfWall,
      rows: shelfRows,
      woodStyle: shelfWood,
    });
    setShelfName('');
    setAddShelfOpen(false);
  };

  const handleMoveShelf = async (shelf: RoomShelf, dir: -1 | 1) => {
    if (!activeRoom) return;
    const nextShelves = activeRoom.shelves.map((s) => {
      if (s.id !== shelf.id) return s;
      const isSide = s.wall === 'left' || s.wall === 'right';
      return {
        ...s,
        position: {
          ...s.position,
          x: isSide ? s.position.x : Math.max(-2.6, Math.min(2.6, +(s.position.x + dir * 0.5).toFixed(2))),
          z: isSide ? Math.max(-2.0, Math.min(1.8, +(s.position.z + dir * 0.5).toFixed(2))) : s.position.z,
        },
      };
    });
    await updateRoom(activeRoom.id, { shelves: nextShelves });
  };

  const handleDeleteShelf = async (shelfId: string) => {
    if (!activeRoom) return;
    await updateRoom(activeRoom.id, {
      shelves: activeRoom.shelves.filter((s) => s.id !== shelfId),
    });
    setSelectedShelfId(null);
    showToast('Shelf removed');
  };

  const handleChangeShelfWood = async (shelfId: string, woodStyle: WoodStyle) => {
    if (!activeRoom) return;
    await updateRoom(activeRoom.id, {
      shelves: activeRoom.shelves.map((s) => (s.id === shelfId ? { ...s, woodStyle } : s)),
    });
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !activeShelf || !itemTitle.trim()) return;
    const newItem: LibraryItem = {
      id: `item_${Date.now()}`,
      title: itemTitle.trim().slice(0, 18),
      fullTitle: itemTitle.trim(),
      mediaType: pickedPostId ? 'post' : 'story',
      thumbnail: itemThumb.trim(),
      spineColor: itemSpine,
      ribbonColor: RIBBON_COLORS[Math.floor(Math.random() * RIBBON_COLORS.length)],
      authorUsername: state.currentUser?.username ?? 'me',
      note: itemNote.trim(),
      createdAt: 'Just now',
      visibility: activeRoom.visibility,
      ...(pickedPostId ? { sourcePostId: pickedPostId } : {}),
    };
    await addItemInRoomShelf(activeRoom.id, activeShelf.id, newItem);
    setItemTitle('');
    setItemNote('');
    setItemThumb('');
    setPickedPostId(null);
    setAddItemOpen(false);
  };

  const handlePickTheme = async (theme: RoomTheme) => {
    if (!activeRoom) return;
    const preset = ROOM_THEME_PRESETS[theme];
    await updateRoom(activeRoom.id, {
      theme,
      wallColor: preset.wallColor,
      floorMaterial: preset.floorMaterial,
    });
  };

  return (
    <div className="space-y-3">
      {/* Top Room Switcher + + New Room + 3D/2D Toggle */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {rooms.map((rm) => (
          <button
            key={rm.id}
            type="button"
            onClick={() => {
              setActiveRoomId(rm.id);
              setSelectedShelfId(null);
            }}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              activeRoom?.id === rm.id
                ? 'bg-[#0EA5A4] text-white shadow-xs'
                : 'bg-[#F4F5F7] text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {rm.name}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setNewRoomOpen(true)}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-[#0EA5A4] bg-[#E6F6F6]/70 px-3 py-1.5 text-xs font-bold text-[#0EA5A4] dark:bg-teal-950/50"
        >
          <Plus className="h-3.5 w-3.5" />
          New Room
        </button>
      </div>

      {/* Empty State when no 3D rooms exist yet */}
      {!activeRoom ? (
        <div className="rounded-3xl border border-slate-200/80 bg-[#FBF8F3] px-6 py-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950">
            <Box className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-extrabold text-[#1F2937] dark:text-white">
            Design your first 3D Library Room
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Choose a sunlit theme, place custom shelves, and display your favorite posts, reels &amp; notes in 3D.
          </p>
          <button
            type="button"
            onClick={() => setNewRoomOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#0EA5A4] px-5 py-2.5 text-xs font-bold text-white shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Create 3D Room
          </button>
        </div>
      ) : (
        <>
          {/* Mode Bar */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-full bg-[#F4F5F7] p-1 text-[11px] font-bold dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMode3D(true)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 transition ${
                  mode3D ? 'bg-white text-[#0EA5A4] shadow-2xs dark:bg-slate-900' : 'text-slate-500'
                }`}
              >
                <Box className="h-3 w-3" />
                3D
              </button>
              <button
                type="button"
                onClick={() => setMode3D(false)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 transition ${
                  !mode3D ? 'bg-white text-[#0EA5A4] shadow-2xs dark:bg-slate-900' : 'text-slate-500'
                }`}
              >
                <List className="h-3 w-3" />
                2D
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setThemeDrawerOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full bg-[#F4F5F7] px-3 py-1.5 text-[11px] font-bold text-[#1F2937] dark:bg-slate-800 dark:text-slate-200"
              >
                <Palette className="h-3.5 w-3.5 text-[#0EA5A4]" />
                Theme
              </button>
              <button
                type="button"
                onClick={() => setCustomizeOpen((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                  customizeOpen
                    ? 'bg-[#0EA5A4] text-white'
                    : 'bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Customize
              </button>
            </div>
          </div>

          {/* Live Theme Swatches */}
          {themeDrawerOpen && (
            <div className="flex gap-2 overflow-x-auto rounded-2xl bg-[#F4F5F7] p-2.5 dark:bg-slate-800">
              {(Object.keys(ROOM_THEME_PRESETS) as RoomTheme[]).map((tKey) => {
                const preset = ROOM_THEME_PRESETS[tKey];
                const active = activeRoom.theme === tKey;
                return (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => void handlePickTheme(tKey)}
                    className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      active
                        ? 'border-[#0EA5A4] bg-white text-[#0EA5A4] shadow-xs dark:bg-slate-900'
                        : 'border-transparent bg-white/70 text-slate-600 dark:bg-slate-900/50 dark:text-slate-300'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-slate-300"
                      style={{ backgroundColor: preset.wallColor }}
                    />
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Customize Room Toolbar */}
          {customizeOpen && (
            <div className="space-y-2 rounded-2xl border border-[#0EA5A4]/30 bg-[#E6F6F6]/45 p-3 dark:bg-teal-950/30">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setAddShelfOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#0EA5A4] px-3 py-1.5 text-[11px] font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Shelf
                </button>
                <button
                  type="button"
                  disabled={!activeShelf}
                  onClick={() => setAddItemOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-[#1F2937] shadow-2xs disabled:opacity-45 dark:bg-slate-800 dark:text-white"
                >
                  <Plus className="h-3.5 w-3.5 text-[#0EA5A4]" />
                  Add Item
                </button>
                <button
                  type="button"
                  onClick={() => void deleteRoom(activeRoom.id)}
                  className="ml-auto inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete Room
                </button>
              </div>

              {activeShelf && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/90 px-3 py-2 text-[11px] dark:bg-slate-900">
                  <span className="font-bold text-[#1F2937] dark:text-white">
                    Shelf: {activeShelf.name}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleMoveShelf(activeShelf, -1)}
                      className="rounded-lg bg-[#F4F5F7] p-1 text-slate-700 dark:bg-slate-800 dark:text-white"
                      aria-label="Slide shelf left"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMoveShelf(activeShelf, 1)}
                      className="rounded-lg bg-[#F4F5F7] p-1 text-slate-700 dark:bg-slate-800 dark:text-white"
                      aria-label="Slide shelf right"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    {(['oak', 'walnut', 'white-matte', 'teal-accent'] as WoodStyle[]).map((ws) => (
                      <button
                        key={ws}
                        type="button"
                        onClick={() => void handleChangeShelfWood(activeShelf.id, ws)}
                        className={`h-4 w-4 rounded-full border ${
                          activeShelf.woodStyle === ws ? 'ring-2 ring-[#0EA5A4]' : 'border-slate-300'
                        }`}
                        style={{
                          backgroundColor:
                            ws === 'oak'
                              ? '#CFA77A'
                              : ws === 'walnut'
                                ? '#6E4C32'
                                : ws === 'white-matte'
                                  ? '#ECEEF1'
                                  : '#0E8A89',
                        }}
                        aria-label={`Wood style ${ws}`}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => void handleDeleteShelf(activeShelf.id)}
                      className="ml-1 rounded-lg bg-rose-50 p-1 text-rose-600 dark:bg-rose-950/60"
                      aria-label="Delete shelf"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3D WebGL Room or Fast 2D List Fallback */}
          {mode3D ? (
            <Library3DScene
              room={activeRoom}
              selectedShelfId={activeShelf?.id ?? null}
              onSelectShelf={(sh) => setSelectedShelfId(sh.id)}
              onSelectItem={(sh, item) => {
                setSelectedShelfId(sh.id);
                showToast(`${item.fullTitle ?? item.title}${item.note ? ` — ${item.note}` : ''}`);
              }}
              onFallbackTo2D={() => setMode3D(false)}
            />
          ) : (
            <div className="space-y-2.5">
              {activeRoom.shelves.map((sh) => (
                <div
                  key={sh.id}
                  onClick={() => setSelectedShelfId(sh.id)}
                  className={`rounded-2xl border p-3 transition ${
                    activeShelf?.id === sh.id
                      ? 'border-[#0EA5A4] bg-[#E6F6F6]/30 dark:bg-teal-950/30'
                      : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="text-xs font-extrabold text-[#1F2937] dark:text-white">
                      {sh.name} ({sh.items.length})
                    </h4>
                    <span className="text-[10px] font-semibold uppercase text-slate-400">
                      {sh.wall} wall • {sh.rows} rows
                    </span>
                  </div>
                  {sh.items.length === 0 ? (
                    <p className="text-[11px] text-slate-400">Empty shelf — tap Customize → Add Item.</p>
                  ) : (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {sh.items.map((item) => (
                        <div
                          key={item.id}
                          className="w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"
                        >
                          {item.thumbnail ? (
                            <SafeImage
                              src={item.thumbnail}
                              alt={item.title}
                              className="h-16 w-full object-cover"
                            />
                          ) : (
                            <div
                              className="flex h-16 w-full items-center justify-center px-1 text-center text-[10px] font-bold text-white"
                              style={{ backgroundColor: item.spineColor }}
                            >
                              {item.title}
                            </div>
                          )}
                          <p className="truncate px-1.5 py-1 text-[10.5px] font-bold text-[#1F2937] dark:text-white">
                            {item.title}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Create Room Modal */}
      {newRoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setNewRoomOpen(false)}
        >
          <form
            onSubmit={handleCreateRoom}
            className="safe-bottom w-full max-w-md space-y-3 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1F2937] dark:text-white">
                New 3D Library Room
              </h3>
              <button type="button" onClick={() => setNewRoomOpen(false)} className="rounded-full p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              required
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Room name (e.g., Cozy Travel Corner)"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(ROOM_THEME_PRESETS) as RoomTheme[]).map((tKey) => (
                <button
                  key={tKey}
                  type="button"
                  onClick={() => setRoomTheme(tKey)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
                    roomTheme === tKey
                      ? 'border-[#0EA5A4] bg-[#E6F6F6] text-[#0B8786] dark:bg-teal-950/50'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-slate-300"
                    style={{ backgroundColor: ROOM_THEME_PRESETS[tKey].wallColor }}
                  />
                  {ROOM_THEME_PRESETS[tKey].label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setAudienceOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-xs font-bold text-[#1F2937] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <span>Visibility: {roomVis.toUpperCase()}</span>
              <span className="text-[#0EA5A4]">Change</span>
            </button>
            <button
              type="submit"
              className="w-full rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white"
            >
              Create 3D Room
            </button>
          </form>
        </div>
      )}

      {/* Add Shelf Modal */}
      {addShelfOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setAddShelfOpen(false)}
        >
          <form
            onSubmit={handleAddShelf}
            className="safe-bottom w-full max-w-md space-y-3 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1F2937] dark:text-white">
                Add Shelf to Room
              </h3>
              <button type="button" onClick={() => setAddShelfOpen(false)} className="rounded-full p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              required
              value={shelfName}
              onChange={(e) => setShelfName(e.target.value)}
              placeholder="Shelf plaque name (e.g., Monsoon Notes)"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {(['back', 'left', 'right', 'center'] as ShelfWall[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setShelfWall(w)}
                  className={`rounded-xl py-2 text-xs font-bold capitalize ${
                    shelfWall === w ? 'bg-[#0EA5A4] text-white' : 'bg-[#F4F5F7] text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-600 dark:text-slate-300">Tiers / Rows: {shelfRows}</span>
              <input
                type="range"
                min={2}
                max={5}
                value={shelfRows}
                onChange={(e) => setShelfRows(Number(e.target.value))}
                className="accent-[#0EA5A4]"
              />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(['oak', 'walnut', 'white-matte', 'teal-accent'] as WoodStyle[]).map((ws) => (
                <button
                  key={ws}
                  type="button"
                  onClick={() => setShelfWood(ws)}
                  className={`rounded-xl py-2 text-[11px] font-bold capitalize ${
                    shelfWood === ws ? 'bg-[#0EA5A4] text-white' : 'bg-[#F4F5F7] text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {ws.replace('-', ' ')}
                </button>
              ))}
            </div>
            <button type="submit" className="w-full rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white">
              Place Shelf
            </button>
          </form>
        </div>
      )}

      {/* Add Item to Shelf Modal */}
      {addItemOpen && activeShelf && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setAddItemOpen(false)}
        >
          <form
            onSubmit={handleAddItem}
            className="safe-bottom max-h-[85vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1F2937] dark:text-white">
                Add to &ldquo;{activeShelf.name}&rdquo;
              </h3>
              <button type="button" onClick={() => setAddItemOpen(false)} className="rounded-full p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            {state.feedPosts.length > 0 && (
              <div>
                <p className="mb-1.5 text-[11px] font-bold text-slate-500">
                  Quick pick from Feed posts:
                </p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {state.feedPosts.slice(0, 10).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPickedPostId(p.id);
                        setItemTitle(p.suggestedBookTitle || p.caption.slice(0, 16));
                        setItemThumb(p.imageUrl);
                      }}
                      className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 ${
                        pickedPostId === p.id ? 'border-[#0EA5A4]' : 'border-transparent'
                      }`}
                    >
                      <SafeImage src={p.imageUrl} alt={p.caption} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            <input
              required
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="Book spine title (e.g., Manali Trip)"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              value={itemNote}
              onChange={(e) => setItemNote(e.target.value)}
              placeholder="Short personal note (optional)"
              className="w-full rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2 text-xs outline-none focus:border-[#0EA5A4] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="flex gap-2">
              {SPINE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setItemSpine(c)}
                  className={`h-6 w-6 rounded-full ${itemSpine === c ? 'ring-2 ring-offset-2 ring-[#0EA5A4]' : ''}`}
                  style={{ backgroundColor: c }}
                  aria-label={`Spine color ${c}`}
                />
              ))}
            </div>
            <button type="submit" className="w-full rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white">
              Add Book to 3D Shelf
            </button>
          </form>
        </div>
      )}

      <AudienceModal
        open={audienceOpen}
        onClose={() => setAudienceOpen(false)}
        initialVisibility={roomVis}
        initialAllowedUids={roomAllowed}
        onSave={(v, a) => {
          setRoomVis(v);
          setRoomAllowed(a);
        }}
      />
    </div>
  );
};
