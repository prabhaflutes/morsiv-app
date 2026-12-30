import type {
  ChatMessage,
  ChatThread,
  FeedPost,
  LibraryRoom,
  NavTab,
  Story,
  UserProfile,
} from '../types';

/**
 * Stale-While-Revalidate local cache keyed by `lastSignedInUid`.
 * Includes durable offline-first decrypted chat message cache (last 200 messages/chat)
 * backed by both `localStorage` (frame-0 synchronous read) and IndexedDB.
 *
 * SECURITY RULE: NEVER store E2EE private keys or raw auth credentials here.
 */
const LAST_UID_KEY = 'morsiv_last_uid_v2';
const CACHE_PREFIX = 'morsiv_swr_v2_';
const MSG_CACHE_PREFIX = 'morsiv_msgs_v1_';
const MSG_IDB_NAME = 'morsiv_offline_cache';
const MSG_IDB_STORE = 'messages';
const MAX_CACHED_MESSAGES = 200;

export interface SwrSnapshot {
  userProfile: UserProfile | null;
  lastActiveTab: NavTab;
  feedPosts: FeedPost[];
  stories: Story[];
  chats: ChatThread[];
  friends: UserProfile[];
  libraryRooms: LibraryRoom[];
  savedAt: number;
}

export function getLastSignedInUid(): string | null {
  try {
    return window.localStorage.getItem(LAST_UID_KEY);
  } catch {
    return null;
  }
}

export function setLastSignedInUid(uid: string | null): void {
  try {
    if (uid) {
      window.localStorage.setItem(LAST_UID_KEY, uid);
    } else {
      window.localStorage.removeItem(LAST_UID_KEY);
    }
  } catch {
    // Ignore quota errors
  }
}

export function readSwrCache(uid: string): SwrSnapshot | null {
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SwrSnapshot;
    if (!parsed || typeof parsed !== 'object') return null;
    const now = Date.now();
    return {
      userProfile: parsed.userProfile ?? null,
      lastActiveTab: parsed.lastActiveTab ?? 'chats',
      feedPosts: Array.isArray(parsed.feedPosts) ? parsed.feedPosts : [],
      stories: Array.isArray(parsed.stories)
        ? parsed.stories.filter((s) => s && s.expiresAt > now)
        : [],
      chats: Array.isArray(parsed.chats) ? parsed.chats : [],
      friends: Array.isArray(parsed.friends) ? parsed.friends : [],
      libraryRooms: Array.isArray(parsed.libraryRooms) ? parsed.libraryRooms : [],
      savedAt: parsed.savedAt ?? 0,
    };
  } catch {
    return null;
  }
}

export function writeSwrCache(uid: string, partial: Partial<SwrSnapshot>): void {
  try {
    const existing = readSwrCache(uid) ?? {
      userProfile: null,
      lastActiveTab: 'chats' as NavTab,
      feedPosts: [],
      stories: [],
      chats: [],
      friends: [],
      libraryRooms: [],
      savedAt: 0,
    };

    const safePosts = (partial.feedPosts ?? existing.feedPosts).slice(0, 40).map((p) => ({
      ...p,
      imageUrl: p.imageUrl?.startsWith('data:') && p.imageUrl.length > 90000 ? '' : p.imageUrl,
    }));

    const now = Date.now();
    const safeStories = (partial.stories ?? existing.stories)
      .filter((s) => s.expiresAt > now)
      .slice(0, 40)
      .map((s) => ({
        ...s,
        mediaUrl: s.mediaUrl?.startsWith('data:') && s.mediaUrl.length > 90000 ? '' : s.mediaUrl,
      }));

    const safeChats = (partial.chats ?? existing.chats).slice(0, 50).map((c) => ({
      ...c,
      messages: [], // Full per-chat decrypted messages live in dedicated message cache
    }));

    const next: SwrSnapshot = {
      ...existing,
      ...partial,
      feedPosts: safePosts,
      stories: safeStories,
      chats: safeChats,
      savedAt: now,
    };
    setLastSignedInUid(uid);
    window.localStorage.setItem(`${CACHE_PREFIX}${uid}`, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearSwrCacheForUid(uid?: string | null): void {
  try {
    const target = uid ?? getLastSignedInUid();
    if (target) {
      window.localStorage.removeItem(`${CACHE_PREFIX}${target}`);
      void clearAllCachedMessages(target);
    }
    window.localStorage.removeItem(LAST_UID_KEY);
  } catch {
    // Ignore
  }
}

// ---------------------------------------------------------------------------
// Offline-First Decrypted Message Cache (last 200 messages per chat)
// ---------------------------------------------------------------------------

function msgKey(uid: string, chatId: string): string {
  return `${MSG_CACHE_PREFIX}${uid}_${chatId}`;
}

function openMsgDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(MSG_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(MSG_IDB_STORE)) {
        idb.createObjectStore(MSG_IDB_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB unavailable'));
  });
}

function sanitizeForMsgCache(messages: ChatMessage[]): ChatMessage[] {
  return messages
    .filter((m) => !m.unsent && m.e2eeState !== 'undecryptable')
    .slice(-MAX_CACHED_MESSAGES)
    .map((m) => ({
      ...m,
      // Keep remote URLs (Cloudinary HTTPS), strip giant inline base64 blobs
      imageUrl: m.imageUrl?.startsWith('data:') && m.imageUrl.length > 90000 ? undefined : m.imageUrl,
    }));
}

/** Frame-0 synchronous read of cached decrypted messages from localStorage */
export function readCachedMessagesSync(uid: string, chatId: string): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(msgKey(uid, chatId));
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as ChatMessage[]) : [];
  } catch {
    return [];
  }
}

/** Full IndexedDB read fallback (supports all 200 messages even with rich metadata) */
export async function readCachedMessagesIdb(uid: string, chatId: string): Promise<ChatMessage[]> {
  try {
    const idb = await openMsgDb();
    return await new Promise((resolve) => {
      const tx = idb.transaction(MSG_IDB_STORE, 'readonly');
      const req = tx.objectStore(MSG_IDB_STORE).get(msgKey(uid, chatId));
      req.onsuccess = () => {
        const res = req.result as { messages?: ChatMessage[] } | undefined;
        resolve(Array.isArray(res?.messages) ? res.messages : []);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return readCachedMessagesSync(uid, chatId);
  }
}

/** Persist last 200 decrypted messages per chat to both IndexedDB and localStorage */
export function writeCachedMessages(uid: string, chatId: string, messages: ChatMessage[]): void {
  const safe = sanitizeForMsgCache(messages);
  if (safe.length === 0 && messages.length > 0) {
    // Do NOT overwrite good cached messages if the incoming batch was only undecryptable placeholders
    return;
  }
  const key = msgKey(uid, chatId);
  try {
    // Store recent subset in localStorage for instant frame-0 synchronous read
    window.localStorage.setItem(key, JSON.stringify(safe.slice(-80)));
  } catch {
    // Ignore quota errors (IndexedDB still holds full 200)
  }
  void openMsgDb()
    .then(
      (idb) =>
        new Promise<void>((resolve) => {
          const tx = idb.transaction(MSG_IDB_STORE, 'readwrite');
          tx.objectStore(MSG_IDB_STORE).put({ key, uid, chatId, messages: safe, updatedAt: Date.now() });
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        })
    )
    .catch(() => {});
}

export function removeCachedMessage(uid: string, chatId: string, messageId: string): void {
  const filteredSync = readCachedMessagesSync(uid, chatId).filter((m) => m.id !== messageId);
  try {
    window.localStorage.setItem(msgKey(uid, chatId), JSON.stringify(filteredSync));
  } catch {
    // Ignore
  }
  void readCachedMessagesIdb(uid, chatId).then((all) => {
    const next = all.filter((m) => m.id !== messageId);
    writeCachedMessages(uid, chatId, next);
  });
}

export async function clearAllCachedMessages(uid: string): Promise<void> {
  const prefix = `${MSG_CACHE_PREFIX}${uid}_`;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) toRemove.push(k);
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore
  }
  try {
    const idb = await openMsgDb();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(MSG_IDB_STORE, 'readwrite');
      const store = tx.objectStore(MSG_IDB_STORE);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = (req.result ?? []) as string[];
        keys.forEach((k) => {
          if (typeof k === 'string' && k.startsWith(prefix)) {
            store.delete(k);
          }
        });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export const RECENT_SEARCHES_KEY = 'morsiv_recent_searches_v1';

export function readRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(term: string): string[] {
  const clean = term.trim();
  if (!clean) return readRecentSearches();
  const prev = readRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...prev].slice(0, 8);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function clearRecentSearches(): void {
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignore
  }
}
