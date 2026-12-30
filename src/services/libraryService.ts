import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import type {
  FloorMaterial,
  LibraryItem,
  LibraryRoom,
  RoomShelf,
  RoomTheme,
  ShelfWall,
  Visibility,
  WoodStyle,
} from '../types';

export const ROOM_THEME_PRESETS: Record<
  RoomTheme,
  {
    label: string;
    wallColor: string;
    floorMaterial: FloorMaterial;
    floorColor: string;
    ambientColor: string;
    accentColor: string;
    skyColor: string;
  }
> = {
  'warm-wood': {
    label: 'Warm Wood',
    wallColor: '#F5EFE4',
    floorMaterial: 'oak-plank',
    floorColor: '#C59A6E',
    ambientColor: '#FFF5E4',
    accentColor: '#0EA5A4',
    skyColor: '#FFF4D8',
  },
  'daylight-minimal': {
    label: 'Daylight Minimal',
    wallColor: '#F7F8FA',
    floorMaterial: 'light-stone',
    floorColor: '#DDE2E7',
    ambientColor: '#FFFFFF',
    accentColor: '#0EA5A4',
    skyColor: '#E8F4FA',
  },
  'cozy-slate': {
    label: 'Cozy Slate',
    wallColor: '#3A4654',
    floorMaterial: 'slate-tile',
    floorColor: '#2B3541',
    ambientColor: '#C8D8E6',
    accentColor: '#38BDF8',
    skyColor: '#8CA6C2',
  },
  'botanical-cream': {
    label: 'Botanical Cream',
    wallColor: '#EEF2E8',
    floorMaterial: 'warm-terrazzo',
    floorColor: '#CFC5B3',
    ambientColor: '#F9FBF2',
    accentColor: '#7A9A7E',
    skyColor: '#E6F5E4',
  },
};

export const WOOD_STYLE_COLORS: Record<WoodStyle, string> = {
  oak: '#CFA77A',
  walnut: '#6E4C32',
  'white-matte': '#ECEEF1',
  'teal-accent': '#0E8A89',
};

export function roomRef(ownerId: string, roomId: string) {
  if (!db) throw new Error('Firestore not ready.');
  return doc(db, 'users', ownerId, 'libraryRooms', roomId);
}

export function roomsCollection(ownerId: string) {
  if (!db) throw new Error('Firestore not ready.');
  return collection(db, 'users', ownerId, 'libraryRooms');
}

export async function createLibraryRoomDoc(opts: {
  ownerId: string;
  name: string;
  theme: RoomTheme;
  visibility: Visibility;
  allowedUids?: string[];
  order: number;
}): Promise<LibraryRoom> {
  const preset = ROOM_THEME_PRESETS[opts.theme];
  const id = `room_${Date.now()}`;
  const now = Date.now();
  const room: LibraryRoom = {
    id,
    ownerId: opts.ownerId,
    name: opts.name.trim() || 'My Library',
    theme: opts.theme,
    wallColor: preset.wallColor,
    floorMaterial: preset.floorMaterial,
    visibility: opts.visibility,
    allowedUids: opts.allowedUids ?? [],
    order: opts.order,
    shelves: [
      {
        id: `sh_${now}`,
        name: 'Featured Picks',
        wall: 'back',
        position: { x: 0, y: 0, z: -2.4 },
        width: 3.4,
        rows: 3,
        woodStyle: 'oak',
        items: [],
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(roomRef(opts.ownerId, id), room);
  return room;
}

export async function updateLibraryRoomDoc(
  ownerId: string,
  roomId: string,
  patch: Partial<Omit<LibraryRoom, 'id' | 'ownerId'>>
): Promise<void> {
  await updateDoc(roomRef(ownerId, roomId), {
    ...patch,
    updatedAt: Date.now(),
  });
}

export async function deleteLibraryRoomDoc(ownerId: string, roomId: string): Promise<void> {
  await deleteDoc(roomRef(ownerId, roomId));
}

export async function addShelfToRoom(
  room: LibraryRoom,
  shelfInput: { name: string; wall: ShelfWall; rows: number; woodStyle: WoodStyle }
): Promise<LibraryRoom> {
  const wallCoords: Record<ShelfWall, { x: number; y: number; z: number }> = {
    back: { x: (room.shelves.filter((s) => s.wall === 'back').length % 2 === 0 ? -1.4 : 1.4), y: 0, z: -2.4 },
    left: { x: -3.2, y: 0, z: -0.4 },
    right: { x: 3.2, y: 0, z: -0.4 },
    center: { x: 0, y: 0, z: 0.4 },
  };
  const newShelf: RoomShelf = {
    id: `sh_${Date.now()}`,
    name: shelfInput.name.trim() || 'New Shelf',
    wall: shelfInput.wall,
    position: wallCoords[shelfInput.wall],
    width: 2.8,
    rows: Math.max(2, Math.min(5, shelfInput.rows)),
    woodStyle: shelfInput.woodStyle,
    items: [],
  };
  const nextShelves = [...room.shelves, newShelf];
  await updateLibraryRoomDoc(room.ownerId, room.id, { shelves: nextShelves });
  return { ...room, shelves: nextShelves, updatedAt: Date.now() };
}

export async function addItemToRoomShelf(
  room: LibraryRoom,
  shelfId: string,
  item: LibraryItem
): Promise<LibraryRoom> {
  const nextShelves = room.shelves.map((s) =>
    s.id === shelfId ? { ...s, items: [...s.items, item] } : s
  );
  await updateLibraryRoomDoc(room.ownerId, room.id, { shelves: nextShelves });
  return { ...room, shelves: nextShelves, updatedAt: Date.now() };
}

/**
 * Fetches another user's visible library rooms while strictly enforcing
 * visibility client-side (backed by `firestore.rules`).
 */
export async function fetchVisibleLibraryRoomsForUser(
  ownerId: string,
  viewerUid: string,
  isApprovedFriend: boolean
): Promise<LibraryRoom[]> {
  if (!db) return [];
  const snap = await getDocs(roomsCollection(ownerId));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryRoom, 'id'>) }))
    .filter((room) => {
      if (ownerId === viewerUid) return true;
      if (room.visibility === 'public') return true;
      if (room.visibility === 'friends' && isApprovedFriend) return true;
      if (room.visibility === 'specific' && (room.allowedUids ?? []).includes(viewerUid)) return true;
      return false;
    })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}
