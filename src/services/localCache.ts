import type { ChatThread, FeedPost, LibraryRoom, NavTab, Story, UserProfile } from '../types';

/**
 * Stale-While-Revalidate local cache keyed by `lastSignedInUid`.
 * SECURITY RULE: NEVER store E2EE private keys or raw auth credentials here.
 */
const LAST_UID_KEY = 'morsiv_last_uid_v2';
const CACHE_PREFIX = 'morsiv_swr_v2_';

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

    // Strip large inline base64 images from feed cache to avoid hitting localStorage 5MB quota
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
      messages: [], // Only metadata + decrypted UI previews stored in SWR cache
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
    }
    window.localStorage.removeItem(LAST_UID_KEY);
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
