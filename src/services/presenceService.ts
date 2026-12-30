import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { UserProfile } from '../types';

const HEARTBEAT_MS = 45_000;
const ONLINE_STALE_MS = 90_000;

function extractLastSeenMs(user: Partial<UserProfile> & { lastSeen?: unknown; lastSeenMs?: number }): number | null {
  if (typeof user.lastSeenMs === 'number' && user.lastSeenMs > 0) return user.lastSeenMs;
  const raw = user.lastSeen as { toMillis?: () => number; seconds?: number } | number | null | undefined;
  if (!raw) return null;
  if (typeof raw === 'number') return raw;
  if (typeof raw.toMillis === 'function') return raw.toMillis();
  if (typeof raw.seconds === 'number') return raw.seconds * 1000;
  return null;
}

/**
 * Staleness-guarded presence formatter used across ChatRoom, ChatsPage, and UserProfilePage.
 * Never gets stuck showing "Online" for offline users.
 */
export function formatUserPresence(
  user?: (Partial<UserProfile> & { isOnline?: boolean; lastSeen?: unknown; lastSeenMs?: number }) | null
): { isOnline: boolean; label: string } {
  if (!user) return { isOnline: false, label: '' };
  if (user.settings?.privacy?.onlineStatus === false) {
    return { isOnline: false, label: '' };
  }

  const lastSeenMs = extractLastSeenMs(user);
  const flagOnline = user.isOnline === true || (user.isOnline === undefined && user.online === true);
  if (flagOnline && lastSeenMs && Date.now() - lastSeenMs < ONLINE_STALE_MS) {
    return { isOnline: true, label: 'Online' };
  }

  if (!lastSeenMs) {
    return { isOnline: false, label: 'Offline' };
  }

  const diffSec = Math.max(0, Math.floor((Date.now() - lastSeenMs) / 1000));
  if (diffSec < 60) return { isOnline: false, label: 'Last seen just now' };
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return { isOnline: false, label: `Last seen ${diffMin}m ago` };

  const d = new Date(lastSeenMs);
  const now = new Date();
  const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return { isOnline: false, label: `Last seen today at ${timeStr}` };

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  if (isYesterday) return { isOnline: false, label: `Last seen yesterday at ${timeStr}` };

  const dateStr = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return { isOnline: false, label: `Last seen ${dateStr} at ${timeStr}` };
}

/**
 * Starts real foreground/background presence tracking with a 45s heartbeat
 * using both Capacitor `appStateChange` and browser `visibilitychange`.
 */
export function startPresenceManager(uid: string, showOnlineStatus: boolean): () => void {
  if (!db) return () => {};
  const userDoc = doc(db, 'users', uid);

  const writePresence = (active: boolean) => {
    const visibleOnline = active && showOnlineStatus;
    void updateDoc(userDoc, {
      isOnline: visibleOnline,
      online: visibleOnline,
      lastSeen: serverTimestamp(),
      lastSeenMs: Date.now(),
    }).catch(() => {});
  };

  let isForeground = document.visibilityState !== 'hidden';
  writePresence(isForeground);

  const heartbeat = window.setInterval(() => {
    if (isForeground) writePresence(true);
  }, HEARTBEAT_MS);

  const onVisibility = () => {
    isForeground = document.visibilityState === 'visible';
    writePresence(isForeground);
  };
  document.addEventListener('visibilitychange', onVisibility);

  const onBeforeUnload = () => {
    writePresence(false);
  };
  window.addEventListener('pagehide', onBeforeUnload);

  let capRemove: (() => Promise<void>) | null = null;
  if (Capacitor.isNativePlatform()) {
    void CapApp.addListener('appStateChange', ({ isActive }) => {
      isForeground = isActive;
      writePresence(isActive);
    }).then((handle) => {
      capRemove = () => handle.remove();
    });
  }

  return () => {
    window.clearInterval(heartbeat);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onBeforeUnload);
    void capRemove?.();
    writePresence(false);
  };
}
