import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { arrayRemove, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

const MAX_TOKENS = 5;
const CURRENT_TOKEN_KEY = 'morsiv_fcm_token_v1';

export type PushType = 'message' | 'incoming_call' | 'call_cancel' | 'social';

export interface PushDiagnostics {
  hasToken: boolean;
  tokenPreview: string;
  serverConfigured: boolean;
  lastError: string | null;
}

let lastPushError: string | null = null;
let cachedTokenValue: string | null = (() => {
  try {
    return window.localStorage.getItem(CURRENT_TOKEN_KEY);
  } catch {
    return null;
  }
})();

export function isPushServerConfigured(): boolean {
  return Boolean((import.meta.env.VITE_PUSH_API_URL as string | undefined)?.trim());
}

export function getPushDiagnostics(): PushDiagnostics {
  let stored = cachedTokenValue;
  if (!stored) {
    try {
      stored = window.localStorage.getItem(CURRENT_TOKEN_KEY);
    } catch {
      stored = null;
    }
  }
  return {
    hasToken: Boolean(stored),
    tokenPreview: stored ? `${stored.slice(0, 8)}…${stored.slice(-4)}` : '',
    serverConfigured: isPushServerConfigured(),
    lastError: lastPushError,
  };
}

/**
 * Registers device FCM token on native Android into `users/{uid}/privateVault/pushTokens`
 * (max 5 tokens) and sets safe boolean `users/{uid}.hasPushEnabled: true`.
 */
export async function registerPushTokens(uid: string): Promise<void> {
  if (!Capacitor.isNativePlatform() || !db) return;
  try {
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') {
      lastPushError = 'Notification permission denied';
      console.warn('[Morsiv Push] Permission not granted:', perm.receive);
      return;
    }

    await PushNotifications.removeAllListeners();

    await PushNotifications.addListener('registration', async (token) => {
      const value = token?.value;
      if (!value || !db) return;
      cachedTokenValue = value;
      lastPushError = null;
      try {
        window.localStorage.setItem(CURRENT_TOKEN_KEY, value);
        const ref = doc(db, 'users', uid, 'privateVault', 'pushTokens');
        const snap = await getDoc(ref);
        const existing: string[] = snap.exists()
          ? Array.isArray(snap.data()?.tokens)
            ? (snap.data()?.tokens as string[])
            : []
          : [];
        const nextTokens = Array.from(new Set([...existing, value])).slice(-MAX_TOKENS);
        await setDoc(ref, { tokens: nextTokens, updatedAt: Date.now() }, { merge: true });
        await updateDoc(doc(db, 'users', uid), { hasPushEnabled: true }).catch(() => {});
      } catch (err) {
        lastPushError = (err as Error)?.message || 'Failed to save push token';
        console.warn('[Morsiv Push] Token save error:', err);
      }
    });

    await PushNotifications.addListener('registrationError', (err) => {
      lastPushError = err?.error || 'FCM registration error';
      console.warn('[Morsiv Push] Registration error:', err);
    });

    await PushNotifications.register();
  } catch (err) {
    lastPushError = (err as Error)?.message || 'Push init failed';
    console.warn('[Morsiv Push] Init error:', err);
  }
}

/** Removes the current device token on sign-out so logged-out phones never ring */
export async function unregisterPushToken(uid: string): Promise<void> {
  if (!db) return;
  const saved = (() => {
    try {
      return cachedTokenValue ?? window.localStorage.getItem(CURRENT_TOKEN_KEY);
    } catch {
      return null;
    }
  })();
  if (!saved) return;
  try {
    const ref = doc(db, 'users', uid, 'privateVault', 'pushTokens');
    await updateDoc(ref, { tokens: arrayRemove(saved), updatedAt: Date.now() }).catch(() => {});
    const snap = await getDoc(ref);
    const remaining: string[] =
      snap.exists() && Array.isArray(snap.data()?.tokens)
        ? (snap.data()?.tokens as string[])
        : [];
    if (remaining.length === 0) {
      await updateDoc(doc(db, 'users', uid), { hasPushEnabled: false }).catch(() => {});
    }
    cachedTokenValue = null;
    window.localStorage.removeItem(CURRENT_TOKEN_KEY);
  } catch (err) {
    console.warn('[Morsiv Push] Unregister error:', err);
  }
}

/**
 * Triggers high-priority FCM push via the Vercel serverless relay (`/api/send-push`).
 * Gracefully skips when `VITE_PUSH_API_URL` is unset and logs errors clearly.
 */
export async function sendPushNotification(opts: {
  targetUid: string;
  type: PushType;
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<void> {
  const apiUrl = (import.meta.env.VITE_PUSH_API_URL as string | undefined)?.trim();
  if (!apiUrl) {
    return;
  }
  if (!auth?.currentUser) return;
  try {
    const idToken = await auth.currentUser.getIdToken();
    const cleanBase = apiUrl.replace(/\/+$/, '');
    const ackUrl = `${cleanBase}/api/call-ack`;
    const resp = await fetch(`${cleanBase}/api/send-push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        targetUid: opts.targetUid,
        type: opts.type,
        title: opts.title,
        body: opts.body,
        data: {
          ...(opts.data ?? {}),
          ...(opts.type === 'incoming_call' ? { ackUrl, calleeUid: opts.targetUid } : {}),
        },
      }),
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      lastPushError = `Push HTTP ${resp.status}: ${text.slice(0, 100)}`;
      console.warn('[Morsiv Push] Relay error:', resp.status, text);
    } else {
      lastPushError = null;
    }
  } catch (err) {
    lastPushError = (err as Error)?.message || 'Push network error';
    console.warn('[Morsiv Push] Send error:', err);
  }
}
