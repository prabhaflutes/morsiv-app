import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AudioRoute, CallType } from '../types';

export interface AudioRoutesState {
  routes: AudioRoute[];
  active: AudioRoute;
  bluetoothName?: string;
}

interface CallAudioPluginInterface {
  startCallAudio(opts: { type: CallType }): Promise<AudioRoutesState>;
  stopCallAudio(): Promise<void>;
  setAudioRoute(opts: { route: AudioRoute; isVideo: boolean }): Promise<AudioRoutesState>;
  getAvailableRoutes(): Promise<AudioRoutesState>;
  setKeepScreenOn(opts: { on: boolean }): Promise<void>;
  enterPipMode(): Promise<{ entered: boolean }>;
  openCallSettings(opts: { kind: 'app' | 'fullscreen' | 'battery' }): Promise<void>;
}

const NativeCallAudio = registerPlugin<CallAudioPluginInterface>('CallAudio');

const DEFAULT_ROUTES: AudioRoutesState = {
  routes: ['earpiece', 'speaker'],
  active: 'speaker',
};

export async function startCallAudio(type: CallType): Promise<AudioRoutesState> {
  if (!Capacitor.isNativePlatform()) {
    return { routes: ['earpiece', 'speaker'], active: type === 'video' ? 'speaker' : 'earpiece' };
  }
  try {
    return await NativeCallAudio.startCallAudio({ type });
  } catch {
    return DEFAULT_ROUTES;
  }
}

export async function stopCallAudio(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NativeCallAudio.stopCallAudio();
  } catch {
    // Ignore
  }
}

export async function setCallAudioRoute(route: AudioRoute, isVideo: boolean): Promise<AudioRoutesState> {
  if (!Capacitor.isNativePlatform()) {
    return { routes: ['earpiece', 'speaker'], active: route };
  }
  try {
    return await NativeCallAudio.setAudioRoute({ route, isVideo });
  } catch {
    return { routes: ['earpiece', 'speaker'], active: route };
  }
}

export async function setKeepScreenOn(on: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NativeCallAudio.setKeepScreenOn({ on });
  } catch {
    // Ignore
  }
}

export async function enterAndroidPipMode(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const res = await NativeCallAudio.enterPipMode();
    return Boolean(res?.entered);
  } catch {
    return false;
  }
}

export async function openAndroidCallSettings(kind: 'app' | 'fullscreen' | 'battery'): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NativeCallAudio.openCallSettings({ kind });
  } catch {
    // Ignore
  }
}
