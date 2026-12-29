import type { AppState } from '../types';

/**
 * Persistence & Phase 2 Firebase Integration Layer
 * ------------------------------------------------
 * Currently persists all state locally in `localStorage` so every edit,
 * shelf, sync group, approval, message, like, and comment survives refresh.
 * Swap these hooks with Firebase Auth + Firestore listeners in Phase 2.
 */

const STORAGE_KEY = 'morsiv_app_state_v1';

export interface FirebaseConfigStub {
  enabled: boolean;
  projectId?: string;
}

export const firebaseConfig: FirebaseConfigStub = {
  enabled: false,
  projectId: undefined,
};

export function loadPersistedState(): AppState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !parsed.currentUser || !Array.isArray(parsed.myShelves)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePersistedState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetPersistedState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

// Phase 2 hook stubs for Firestore & WebRTC signaling
export const backendHooks = {
  syncLibraryToCloud: async (_groupId: string) => ({ synced: true, mode: 'local' as const }),
  sendRealtimeMessage: async (_chatId: string, _text: string) => ({ ok: true, mode: 'local' as const }),
  createWebRTCSession: async (_chatId: string, _mode: 'voice' | 'video') => ({
    sessionId: `rtc-${Date.now()}`,
    mode: 'local-preview' as const,
  }),
};
