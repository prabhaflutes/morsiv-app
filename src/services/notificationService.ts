import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { clearNativeChatNotification } from './callAudioService';
import { isPushServerConfigured } from './pushService';

const CHANNEL_MESSAGES = 'morsiv_messages';
const CHANNEL_CALLS = 'morsiv_calls';
const CHANNEL_SOCIAL = 'morsiv_social';

let initialized = false;

/** Deterministic positive 32-bit int hash so repeated messages stack into ONE notification per chatId */
function hashId(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = ((h << 5) - h + key.charCodeAt(i)) | 0;
  }
  return Math.max(1, Math.abs(h) % 2_000_000_000);
}

/** Plays a subtle soft pop chime in foreground */
export function playSubtleNotificationTone(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
    window.setTimeout(() => void ctx.close().catch(() => {}), 400);
  } catch {
    // Ignore autoplay blocks
  }
}

export async function initLocalNotifications(
  onAction: (extra: { kind?: string; chatId?: string; callId?: string; userId?: string }) => void
): Promise<void> {
  if (!Capacitor.isNativePlatform() || initialized) return;
  initialized = true;
  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return;

    await LocalNotifications.createChannel({
      id: CHANNEL_MESSAGES,
      name: 'Messages',
      description: 'New encrypted messages on Morsiv',
      importance: 4,
      sound: 'default',
      vibration: true,
    }).catch(() => {});

    await LocalNotifications.createChannel({
      id: CHANNEL_CALLS,
      name: 'Incoming Calls',
      description: 'Incoming voice and video calls',
      importance: 5,
      sound: 'default',
      vibration: true,
    }).catch(() => {});

    await LocalNotifications.createChannel({
      id: CHANNEL_SOCIAL,
      name: 'Social Activity',
      description: 'Friend requests, @mentions, and post tags',
      importance: 3,
      sound: 'default',
      vibration: true,
    }).catch(() => {});

    await LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
      const extra = (ev.notification?.extra ?? {}) as {
        kind?: string;
        chatId?: string;
        callId?: string;
        userId?: string;
      };
      onAction(extra);
    });
  } catch {
    // Ignore if plugin unavailable
  }
}

/**
 * Clears any displayed notification banner (both local and FCM MessagingStyle stack)
 * when the user opens a specific ChatRoom.
 */
export async function clearChatNotification(chatId: string): Promise<void> {
  if (!chatId || !Capacitor.isNativePlatform()) return;
  void clearNativeChatNotification(chatId);
  try {
    await LocalNotifications.cancel({ notifications: [{ id: hashId(`msg:${chatId}`) }] });
  } catch {
    // Ignore
  }
}

export async function notifyNewMessage(opts: {
  senderName: string;
  body: string;
  chatId: string;
  soundEnabled?: boolean;
}): Promise<void> {
  const isBg = document.visibilityState === 'hidden';
  // Anti-spam rule: when native Android has FCM push server configured and app is backgrounded,
  // suppress duplicate local notification so ONLY FCM delivers it.
  if (Capacitor.isNativePlatform() && isBg && isPushServerConfigured()) {
    return;
  }
  if (!isBg && opts.soundEnabled !== false) {
    playSubtleNotificationTone();
    // When app is already foregrounded, subtle in-app pop is cleaner than spamming OS banner
    return;
  }
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: hashId(`msg:${opts.chatId}`),
          title: opts.senderName,
          body: opts.body,
          channelId: CHANNEL_MESSAGES,
          autoCancel: true,
          schedule: { at: new Date(Date.now() + 80) },
          extra: { kind: 'message', chatId: opts.chatId },
        },
      ],
    });
  } catch {
    // Ignore
  }
}

export async function notifyIncomingCall(opts: {
  callerName: string;
  type: 'audio' | 'video';
  callId: string;
}): Promise<void> {
  const isBg = document.visibilityState === 'hidden';
  if (Capacitor.isNativePlatform() && isBg && isPushServerConfigured()) {
    return;
  }
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: hashId(`call:${opts.callId}`),
          title: `Incoming ${opts.type === 'video' ? 'video' : 'voice'} call`,
          body: `${opts.callerName} is calling…`,
          channelId: CHANNEL_CALLS,
          autoCancel: true,
          schedule: { at: new Date(Date.now() + 50) },
          extra: { kind: 'call', callId: opts.callId },
        },
      ],
    });
  } catch {
    // Ignore
  }
}

export async function notifySocial(opts: {
  title: string;
  body: string;
  userId?: string;
}): Promise<void> {
  const isBg = document.visibilityState === 'hidden';
  if (Capacitor.isNativePlatform() && isBg && isPushServerConfigured()) {
    return;
  }
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: hashId(`social:${opts.title}:${opts.userId ?? ''}`),
          title: opts.title,
          body: opts.body,
          channelId: CHANNEL_SOCIAL,
          autoCancel: true,
          schedule: { at: new Date(Date.now() + 100) },
          extra: { kind: 'social', userId: opts.userId },
        },
      ],
    });
  } catch {
    // Ignore
  }
}
