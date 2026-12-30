import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import type { CallDoc, CallStatus, CallType } from '../types';

/**
 * Morsiv WebRTC 1-on-1 Voice & Video Call Signaling Service
 * ---------------------------------------------------------
 * - Firestore collection: `calls/{callId}` (+ `callerCandidates`, `calleeCandidates`)
 * - Fixes ICE candidate race condition by queuing remote candidates until
 *   `pc.remoteDescription` is set, then flushing immediately after.
 * - Optional TURN support via VITE_TURN_URL / VITE_TURN_USERNAME / VITE_TURN_CREDENTIAL.
 */

export function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
        'stun:stun.cloudflare.com:3478',
      ],
    },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL as string | undefined;
  const turnUser = import.meta.env.VITE_TURN_USERNAME as string | undefined;
  const turnCred = import.meta.env.VITE_TURN_CREDENTIAL as string | undefined;
  if (turnUrl && turnUser && turnCred) {
    servers.push({
      urls: turnUrl,
      username: turnUser,
      credential: turnCred,
    });
  }
  return servers;
}

export class ActiveCallController {
  pc: RTCPeerConnection;
  localStream: MediaStream | null = null;
  remoteStream: MediaStream;
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private unsubs: Unsubscribe[] = [];
  private ringTimer: number | null = null;
  private cleaned = false;
  callId: string;

  constructor(callId: string) {
    this.callId = callId;
    this.pc = new RTCPeerConnection({
      iceServers: buildIceServers(),
      iceCandidatePoolSize: 10,
    });
    this.remoteStream = new MediaStream();
  }

  private async flushQueuedCandidates(): Promise<void> {
    if (!this.pc.remoteDescription) return;
    while (this.pendingRemoteCandidates.length > 0) {
      const cand = this.pendingRemoteCandidates.shift()!;
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidate errors
      }
    }
  }

  async acquireMedia(type: CallType): Promise<MediaStream> {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: type === 'video' ? { facingMode: 'user' } : false,
    });
    this.localStream = stream;
    stream.getTracks().forEach((track) => this.pc.addTrack(track, stream));
    return stream;
  }

  attachHandlers(opts: {
    onRemoteTrack: (stream: MediaStream) => void;
    onStatusChange: (status: CallStatus) => void;
    onConnectionFailed: (message: string) => void;
  }) {
    this.pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((t) => this.remoteStream.addTrack(t));
      if (!event.streams[0] && event.track) {
        this.remoteStream.addTrack(event.track);
      }
      opts.onRemoteTrack(this.remoteStream);
    };

    this.pc.oniceconnectionstatechange = () => {
      const st = this.pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        opts.onStatusChange('connected');
      } else if (st === 'failed') {
        try {
          this.pc.restartIce();
        } catch {
          opts.onConnectionFailed('Call connection lost. Please retry.');
        }
      }
    };
  }

  async startOutgoing(opts: {
    callDoc: Omit<CallDoc, 'offer' | 'answer' | 'status' | 'createdAt'>;
    onRemoteTrack: (stream: MediaStream) => void;
    onStatusChange: (status: CallStatus) => void;
    onConnectionFailed: (message: string) => void;
  }): Promise<void> {
    if (!db) throw new Error('Firestore not ready.');
    this.attachHandlers(opts);

    const callRef = doc(db, 'calls', this.callId);
    const callerCandidatesCol = collection(db, 'calls', this.callId, 'callerCandidates');
    const calleeCandidatesCol = collection(db, 'calls', this.callId, 'calleeCandidates');

    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        void addDoc(callerCandidatesCol, event.candidate.toJSON()).catch(() => {});
      }
    };

    const offer = await this.pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: opts.callDoc.type === 'video',
    });
    await this.pc.setLocalDescription(offer);

    const sanitizedCallDoc = {
      callId: opts.callDoc.callId,
      chatId: opts.callDoc.chatId,
      type: opts.callDoc.type,
      callerId: opts.callDoc.callerId,
      callerName: opts.callDoc.callerName || opts.callDoc.callerHandle?.replace(/^@/, '') || 'User',
      callerHandle: opts.callDoc.callerHandle ?? '',
      callerAvatar: opts.callDoc.callerAvatar ?? null,
      calleeId: opts.callDoc.calleeId,
      calleeName: opts.callDoc.calleeName || opts.callDoc.calleeHandle?.replace(/^@/, '') || 'User',
      calleeHandle: opts.callDoc.calleeHandle ?? '',
      calleeAvatar: opts.callDoc.calleeAvatar ?? null,
      status: 'ringing' as const,
      offer: { type: offer.type, sdp: offer.sdp ?? '' },
      answer: null,
      createdAt: Date.now(),
    };

    await setDoc(callRef, sanitizedCallDoc);

    // 45s unanswered ring timeout
    this.ringTimer = window.setTimeout(() => {
      void updateDoc(callRef, { status: 'missed', endedAt: Date.now() }).catch(() => {});
      opts.onStatusChange('missed');
      this.cleanup();
    }, 45000);

    // Watch answer & status
    this.unsubs.push(
      onSnapshot(callRef, async (snap) => {
        if (!snap.exists() || this.cleaned) return;
        const data = snap.data() as CallDoc;
        if (data.status === 'declined' || data.status === 'ended' || data.status === 'missed') {
          opts.onStatusChange(data.status);
          this.cleanup();
          return;
        }
        if (data.answer && !this.pc.currentRemoteDescription) {
          if (this.ringTimer) {
            window.clearTimeout(this.ringTimer);
            this.ringTimer = null;
          }
          try {
            await this.pc.setRemoteDescription(new RTCSessionDescription(data.answer));
            await this.flushQueuedCandidates();
            opts.onStatusChange('connected');
          } catch {
            opts.onConnectionFailed('Could not establish call audio/video.');
          }
        }
      })
    );

    // Watch callee ICE candidates (queued until remoteDescription set!)
    this.unsubs.push(
      onSnapshot(calleeCandidatesCol, (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const cand = change.doc.data() as RTCIceCandidateInit;
            if (this.pc.remoteDescription) {
              void this.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            } else {
              this.pendingRemoteCandidates.push(cand);
            }
          }
        });
      })
    );
  }

  async acceptIncoming(opts: {
    callDoc: CallDoc;
    onRemoteTrack: (stream: MediaStream) => void;
    onStatusChange: (status: CallStatus) => void;
    onConnectionFailed: (message: string) => void;
  }): Promise<void> {
    if (!db) throw new Error('Firestore not ready.');
    this.attachHandlers(opts);

    const callRef = doc(db, 'calls', this.callId);
    const callerCandidatesCol = collection(db, 'calls', this.callId, 'callerCandidates');
    const calleeCandidatesCol = collection(db, 'calls', this.callId, 'calleeCandidates');

    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        void addDoc(calleeCandidatesCol, event.candidate.toJSON()).catch(() => {});
      }
    };

    if (!opts.callDoc.offer) {
      throw new Error('Call offer is missing.');
    }
    await this.pc.setRemoteDescription(new RTCSessionDescription(opts.callDoc.offer));
    await this.flushQueuedCandidates();

    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);

    await updateDoc(callRef, {
      status: 'connected',
      answer: { type: answer.type, sdp: answer.sdp },
    });
    opts.onStatusChange('connected');

    this.unsubs.push(
      onSnapshot(callerCandidatesCol, (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const cand = change.doc.data() as RTCIceCandidateInit;
            if (this.pc.remoteDescription) {
              void this.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            } else {
              this.pendingRemoteCandidates.push(cand);
            }
          }
        });
      })
    );

    this.unsubs.push(
      onSnapshot(callRef, (snap) => {
        if (!snap.exists() || this.cleaned) return;
        const data = snap.data() as CallDoc;
        if (data.status === 'ended' || data.status === 'declined' || data.status === 'missed') {
          opts.onStatusChange(data.status);
          this.cleanup();
        }
      })
    );
  }

  toggleMute(muted: boolean): void {
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  }

  toggleCamera(off: boolean): void {
    this.localStream?.getVideoTracks().forEach((t) => {
      t.enabled = !off;
    });
  }

  async flipCamera(front: boolean): Promise<void> {
    if (!this.localStream) return;
    const newStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: front ? 'user' : 'environment' },
    });
    const newTrack = newStream.getVideoTracks()[0];
    if (!newTrack) return;
    const sender = this.pc.getSenders().find((s) => s.track?.kind === 'video');
    if (sender) await sender.replaceTrack(newTrack);
    this.localStream.getVideoTracks().forEach((t) => {
      t.stop();
      this.localStream?.removeTrack(t);
    });
    this.localStream.addTrack(newTrack);
  }

  async hangUp(finalStatus: CallStatus = 'ended'): Promise<void> {
    if (db) {
      await updateDoc(doc(db, 'calls', this.callId), {
        status: finalStatus,
        endedAt: Date.now(),
      }).catch(() => {});
    }
    this.cleanup();
  }

  cleanup(): void {
    if (this.cleaned) return;
    this.cleaned = true;
    if (this.ringTimer) {
      window.clearTimeout(this.ringTimer);
      this.ringTimer = null;
    }
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    try {
      this.pc.close();
    } catch {
      // Ignore
    }
  }
}

export async function declineIncomingCall(callId: string): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'calls', callId), {
    status: 'declined',
    endedAt: Date.now(),
  }).catch(() => {});
}

/** Plays a gentle synthetic ringtone using Web Audio API */
export function startWebAudioRingtone(): () => void {
  let stopped = false;
  let timer: number | null = null;
  let ctx: AudioContext | null = null;

  const playChime = () => {
    if (stopped) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!ctx) ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch {
      // Autoplay blocked before gesture
    }
  };

  playChime();
  timer = window.setInterval(playChime, 2200);

  return () => {
    stopped = true;
    if (timer) window.clearInterval(timer);
    if (ctx) void ctx.close().catch(() => {});
  };
}

/** Gentle subtle ringback pulse played for caller while waiting for callee */
export function startWebAudioRingback(): () => void {
  let stopped = false;
  let timer: number | null = null;
  let ctx: AudioContext | null = null;

  const playPulse = () => {
    if (stopped) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!ctx) ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.85);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.9);
    } catch {
      // Ignore autoplay blocks
    }
  };

  playPulse();
  timer = window.setInterval(playPulse, 3000);

  return () => {
    stopped = true;
    if (timer) window.clearInterval(timer);
    if (ctx) void ctx.close().catch(() => {});
  };
}

