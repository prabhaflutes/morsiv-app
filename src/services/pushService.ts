import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { arrayRemove, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

const MAX_TOKENS = 5;
const CURRENT_TOKEN_KEY = 'morsiv_fcm_token_v1';

export type PushType = 'message' | 'incoming_call' | 'call_cancel' | 'social';

/**
 * Registers device FCM token on native Android into `users/{uid}/privateVault/pushTokens`
 * (max 5 tokens) and sets safe boolean `users/{uid}.hasPushEnabled: true`.
 */
export async function registerPushTokens(uid: string): Promise<void> {
  if (!Capacitor.isNativePlatform() || !db) return;
  try {
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') return;

    await PushNotifications.removeAllListeners();

    await PushNotifications.addListener('registration', async (token) => {
      const value = token?.value;
      if (!value || !db) return;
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
      } catch {
        // Ignore token write errors
      }
    });

    await PushNotifications.addListener('registrationError', () => {});

    await PushNotifications.register();
  } catch {
    // Gracefully skip if FCM / google-services.json not yet configured
  }
}

/** Removes the current device token on sign-out so logged-out phones never ring */
export async function unregisterPushToken(uid: string): Promise<void> {
  if (!db) return;
  const saved = (() => {
    try {
      return window.localStorage.getItem(CURRENT_TOKEN_KEY);
    } catch {
      return null;
    }
  })();
  if (!saved) return;
  try {
    const ref = doc(db, 'users', uid, 'privateVault', 'pushTokens');
    await updateDoc(ref, { tokens: arrayRemove(saved), updatedAt: Date.now() }).catch(() => {});
    const snap = await getDoc(ref);
    const remaining: string[] = snap.exists() && Array.isArray(snap.data()?.tokens)
      ? (snap.data()?.tokens as string[])
      : [];
    if (remaining.length === 0) {
      await updateDoc(doc(db, 'users', uid), { hasPushEnabled: false }).catch(() => {});
    }
    window.localStorage.removeItem(CURRENT_TOKEN_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Triggers high-priority FCM push via the Vercel serverless relay (`/api/send-push`).
 * Gracefully skips when `VITE_PUSH_API_URL` is unset.
 */
export async function sendPushNotification(opts: {
  targetUid: string;
  type: PushType;
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<void> {
  const apiUrl = (import.meta.env.VITE_PUSH_API_URL as string | undefined)?.trim();
  if (!apiUrl || !auth?.currentUser) return;
  try {
    const idToken = await auth.currentUser.getIdToken();
    const cleanBase = apiUrl.replace(/\/+$/, '');
    const ackUrl = `${cleanBase}/api/call-ack`;
    await fetch(`${cleanBase}/api/send-push`, {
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
  } catch {
    // Never block messaging or calling UI on push relay failures
  }
}
