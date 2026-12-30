import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const CHANNEL_MESSAGES = 'morsiv_messages';
const CHANNEL_CALLS = 'morsiv_calls';
const CHANNEL_SOCIAL = 'morsiv_social';

let initialized = false;
let notifIdCounter = 1000;

function nextId(): number {
  notifIdCounter = (notifIdCounter + 1) % 2_000_000;
  return notifIdCounter;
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

export async function notifyNewMessage(opts: {
  senderName: string;
  body: string;
  chatId: string;
  soundEnabled?: boolean;
}): Promise<void> {
  if (opts.soundEnabled !== false) playSubtleNotificationTone();
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: nextId(),
          title: opts.senderName,
          body: opts.body,
          channelId: CHANNEL_MESSAGES,
          schedule: { at: new Date(Date.now() + 120) },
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
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: nextId(),
          title: `Incoming ${opts.type === 'video' ? 'video' : 'voice'} call`,
          body: `Incoming ${opts.type === 'video' ? 'video' : 'voice'} call from ${opts.callerName}`,
          channelId: CHANNEL_CALLS,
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
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: nextId(),
          title: opts.title,
          body: opts.body,
          channelId: CHANNEL_SOCIAL,
          schedule: { at: new Date(Date.now() + 120) },
          extra: { kind: 'social', userId: opts.userId },
        },
      ],
    });
  } catch {
    // Ignore
  }
}
