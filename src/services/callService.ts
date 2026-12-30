import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import type { CallDoc, CallStats, CallStatus, CallType } from '../types';

/**
 * Morsiv Ultra-Low-Latency WebRTC 1-on-1 Voice & HD Video Signaling Engine
 * -------------------------------------------------------------------------
 * - Audio: 48kHz mono, latency 0, contentHint='speech', Opus 10ms SDP munging,
 *   high networkPriority, playoutDelayHint=0 & jitterBufferTarget=0.
 * - Video: 1280x720@30 (fallback 640x480@24), contentHint='motion', H.264 preferred,
 *   adaptive bitrate (700k - 2M) inside 2s getStats() loop.
 * - Handshake: calling -> ringing (calleeAckAt) -> answered/connected | offline | busy | missed.
 * - Hold/Resume + RTCDataChannel in-call quick reactions.
 */

export async function buildIceServers(): Promise<RTCIceServer[]> {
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

  const turnUrl = (import.meta.env.VITE_TURN_URL as string | undefined)?.trim();
  const turnUser = (import.meta.env.VITE_TURN_USERNAME as string | undefined)?.trim();
  const turnCred = (import.meta.env.VITE_TURN_CREDENTIAL as string | undefined)?.trim();
  if (turnUrl && turnUser && turnCred) {
    servers.push({ urls: turnUrl, username: turnUser, credential: turnCred });
  }

  const meteredDomain = (import.meta.env.VITE_METERED_DOMAIN as string | undefined)?.trim();
  const meteredKey = (import.meta.env.VITE_METERED_API_KEY as string | undefined)?.trim();
  if (meteredDomain && meteredKey) {
    try {
      const res = await fetch(
        `https://${meteredDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`
      );
      if (res.ok) {
        const list = (await res.json()) as RTCIceServer[];
        if (Array.isArray(list)) servers.push(...list);
      }
    } catch {
      // Fallback to STUN cleanly
    }
  }
  return servers;
}

/** Munge Opus fmtp line for 10ms low-latency speech packets */
function tuneOpusLowLatencySdp(sdp?: string): string {
  if (!sdp) return '';
  const opusMatch = sdp.match(/a=rtpmap:(\d+)\s+opus\/48000\/2/i);
  if (!opusMatch) return sdp;
  const pt = opusMatch[1];
  const lowLatencyParams =
    'minptime=10;ptime=10;maxaveragebitrate=32000;usedtx=1;useinbandfec=1;stereo=0';
  const fmtpRegex = new RegExp(`a=fmtp:${pt}\\s+([^\\r\\n]+)`, 'i');
  if (fmtpRegex.test(sdp)) {
    return sdp.replace(fmtpRegex, `a=fmtp:${pt} $1;${lowLatencyParams}`);
  }
  return sdp.replace(
    new RegExp(`(a=rtpmap:${pt}\\s+opus/48000/2[^\\r\\n]*)`, 'i'),
    `$1\r\na=fmtp:${pt} ${lowLatencyParams}`
  );
}

/** Prefer hardware H.264 codec when available, falling back to VP8/VP9 */
function preferH264OnTransceiver(transceiver: RTCRtpTransceiver): void {
  try {
    const caps = RTCRtpSender.getCapabilities?.('video');
    if (!caps?.codecs) return;
    const h264 = caps.codecs.filter((c) => c.mimeType.toLowerCase() === 'video/h264');
    const rest = caps.codecs.filter((c) => c.mimeType.toLowerCase() !== 'video/h264');
    if (h264.length > 0 && typeof transceiver.setCodecPreferences === 'function') {
      transceiver.setCodecPreferences([...h264, ...rest]);
    }
  } catch {
    // Ignore on unsupported WebViews
  }
}

export class ActiveCallController {
  pc: RTCPeerConnection;
  localStream: MediaStream | null = null;
  remoteStream: MediaStream;
  private dataChannel: RTCDataChannel | null = null;
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private unsubs: Unsubscribe[] = [];
  private noAckTimer: number | null = null;
  private ringTimer: number | null = null;
  private statsTimer: number | null = null;
  private prevPacketsSent = 0;
  private prevPacketsLost = 0;
  private currentVideoBitrate = 1_800_000;
  private cleaned = false;
  callId: string;
  private onReactionCb?: (emoji: string) => void;

  constructor(callId: string, iceServers?: RTCIceServer[]) {
    this.callId = callId;
    this.pc = new RTCPeerConnection({
      iceServers: iceServers ?? [
        {
          urls: [
            'stun:stun.l.google.com:19302',
            'stun:stun1.l.google.com:19302',
            'stun:stun.cloudflare.com:3478',
          ],
        },
      ],
      iceCandidatePoolSize: 6,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      iceTransportPolicy: 'all',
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
    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
      sampleRate: 48000,
      ...( { latency: 0 } as Record<string, unknown> ),
    };

    let stream: MediaStream;
    if (type === 'video') {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
            facingMode: 'user',
          },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 24 },
            facingMode: 'user',
          },
        });
      }
    } else {
      stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
    }

    this.localStream = stream;
    stream.getAudioTracks().forEach((t) => {
      try {
        (t as MediaStreamTrack & { contentHint?: string }).contentHint = 'speech';
      } catch {
        // Ignore
      }
      const sender = this.pc.addTrack(t, stream);
      void this.tuneAudioSender(sender);
    });
    stream.getVideoTracks().forEach((t) => {
      try {
        (t as MediaStreamTrack & { contentHint?: string }).contentHint = 'motion';
      } catch {
        // Ignore
      }
      const sender = this.pc.addTrack(t, stream);
      void this.tuneVideoSender(sender, 1_800_000);
    });

    this.pc.getTransceivers().forEach((tr) => {
      if (tr.sender.track?.kind === 'video') {
        preferH264OnTransceiver(tr);
      }
    });

    return stream;
  }

  private async tuneAudioSender(sender: RTCRtpSender): Promise<void> {
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
      params.encodings[0].maxBitrate = 32_000;
      (params.encodings[0] as RTCRtpEncodingParameters & { priority?: string; networkPriority?: string }).priority = 'high';
      (params.encodings[0] as RTCRtpEncodingParameters & { priority?: string; networkPriority?: string }).networkPriority = 'high';
      await sender.setParameters(params);
    } catch {
      // Ignore on unsupported engines
    }
  }

  private async tuneVideoSender(sender: RTCRtpSender, maxBitrate: number): Promise<void> {
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
      const enc = params.encodings[0] as RTCRtpEncodingParameters & { minBitrate?: number };
      enc.maxBitrate = maxBitrate;
      enc.minBitrate = 500_000;
      enc.maxFramerate = 30;
      // Maintain crisp HD resolution instead of crushing down to blurry 180p on brief dips
      params.degradationPreference = 'maintain-resolution';
      await sender.setParameters(params);
    } catch {
      // Fallback without minBitrate if engine rejects it
      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
        params.encodings[0].maxBitrate = maxBitrate;
        params.encodings[0].maxFramerate = 30;
        params.degradationPreference = 'maintain-resolution';
        await sender.setParameters(params);
      } catch {
        // Ignore
      }
    }
  }

  attachHandlers(opts: {
    onRemoteTrack: (stream: MediaStream) => void;
    onStatusChange: (status: CallStatus, holdBy?: string | null) => void;
    onConnectionFailed: (message: string) => void;
    onStats?: (stats: CallStats) => void;
    onReaction?: (emoji: string) => void;
  }) {
    this.onReactionCb = opts.onReaction;

    this.pc.ontrack = (event) => {
      // Force zero-buffer low-latency playout on every incoming track (especially audio!)
      try {
        const recv = event.receiver as RTCRtpReceiver & {
          playoutDelayHint?: number;
          jitterBufferTarget?: number;
        };
        recv.playoutDelayHint = 0;
        recv.jitterBufferTarget = 0;
      } catch {
        // Ignore on older WebViews
      }

      event.streams[0]?.getTracks().forEach((t) => this.remoteStream.addTrack(t));
      if (!event.streams[0] && event.track) {
        this.remoteStream.addTrack(event.track);
      }
      opts.onRemoteTrack(this.remoteStream);
    };

    this.pc.ondatachannel = (ev) => {
      this.wireDataChannel(ev.channel);
    };

    this.pc.oniceconnectionstatechange = () => {
      const st = this.pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        opts.onStatusChange('connected');
      } else if (st === 'disconnected' || st === 'failed') {
        try {
          this.pc.restartIce();
        } catch {
          opts.onConnectionFailed('Call connection lost. Please retry.');
        }
      }
    };

    // 2-second getStats() network monitor + adaptive video bitrate loop
    if (this.statsTimer) window.clearInterval(this.statsTimer);
    this.statsTimer = window.setInterval(async () => {
      if (this.cleaned) return;
      try {
        const report = await this.pc.getStats();
        let rttMs: number | null = null;
        let packetsSent = 0;
        let packetsLost = 0;
        report.forEach((stat) => {
          if (stat.type === 'candidate-pair' && stat.state === 'succeeded' && typeof stat.currentRoundTripTime === 'number') {
            rttMs = Math.round(stat.currentRoundTripTime * 1000);
          }
          if (stat.type === 'outbound-rtp' && stat.kind === 'video') {
            packetsSent += stat.packetsSent ?? 0;
          }
          if (stat.type === 'remote-inbound-rtp' && stat.kind === 'video') {
            packetsLost += stat.packetsLost ?? 0;
          }
        });

        const deltaSent = Math.max(0, packetsSent - this.prevPacketsSent);
        const deltaLost = Math.max(0, packetsLost - this.prevPacketsLost);
        this.prevPacketsSent = packetsSent;
        this.prevPacketsLost = packetsLost;
        const lossPct = deltaSent + deltaLost > 0 ? Math.round((deltaLost / (deltaSent + deltaLost)) * 100) : 0;

        let bars: 0 | 1 | 2 | 3 = 3;
        if (rttMs === null) bars = 2;
        else if (rttMs > 380 || lossPct > 6) bars = 1;
        else if (rttMs > 200 || lossPct > 2) bars = 2;

        opts.onStats?.({ rttMs, packetLossPct: lossPct, bars });

        // Adaptive video bitrate step-down / step-up
        const videoSender = this.pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          if (lossPct > 5 || (rttMs !== null && rttMs > 350)) {
            this.currentVideoBitrate = Math.max(700_000, this.currentVideoBitrate - 250_000);
            void this.tuneVideoSender(videoSender, this.currentVideoBitrate);
          } else if (lossPct < 2 && (rttMs === null || rttMs < 180) && this.currentVideoBitrate < 1_800_000) {
            this.currentVideoBitrate = Math.min(1_800_000, this.currentVideoBitrate + 150_000);
            void this.tuneVideoSender(videoSender, this.currentVideoBitrate);
          }
        }
      } catch {
        // Ignore transient stats errors
      }
    }, 2000);
  }

  private wireDataChannel(ch: RTCDataChannel) {
    this.dataChannel = ch;
    ch.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { type?: string; emoji?: string };
        if (msg.type === 'reaction' && msg.emoji) {
          this.onReactionCb?.(msg.emoji);
        }
      } catch {
        // Ignore malformed
      }
    };
  }

  sendReaction(emoji: string): void {
    try {
      if (this.dataChannel?.readyState === 'open') {
        this.dataChannel.send(JSON.stringify({ type: 'reaction', emoji }));
      }
    } catch {
      // Ignore
    }
  }

  async startOutgoing(opts: {
    callDoc: Omit<CallDoc, 'offer' | 'answer' | 'status' | 'createdAt'>;
    onRemoteTrack: (stream: MediaStream) => void;
    onStatusChange: (status: CallStatus, holdBy?: string | null) => void;
    onConnectionFailed: (message: string) => void;
    onStats?: (stats: CallStats) => void;
    onReaction?: (emoji: string) => void;
    onNoAckTimeout?: () => void;
    onMissedTimeout?: () => void;
  }): Promise<void> {
    if (!db) throw new Error('Firestore not ready.');
    this.attachHandlers(opts);
    this.wireDataChannel(this.pc.createDataChannel('morsiv-ctrl'));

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
    const tunedOfferSdp = tuneOpusLowLatencySdp(offer.sdp);
    await this.pc.setLocalDescription({ type: offer.type, sdp: tunedOfferSdp });

    await setDoc(callRef, {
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
      status: 'calling',
      calleeAckAt: null,
      holdBy: null,
      offer: { type: offer.type, sdp: tunedOfferSdp },
      answer: null,
      createdAt: Date.now(),
    });

    // 10s no-ack timer: if callee never acknowledged ringing, mark offline!
    let acked = false;
    this.noAckTimer = window.setTimeout(() => {
      if (!acked && !this.cleaned) {
        void updateDoc(callRef, { status: 'offline', endedAt: Date.now() }).catch(() => {});
        opts.onNoAckTimeout?.();
        opts.onStatusChange('offline');
        this.cleanup();
      }
    }, 10_000);

    // 45s unanswered ring timeout -> missed
    this.ringTimer = window.setTimeout(() => {
      if (!this.cleaned) {
        void updateDoc(callRef, { status: 'missed', endedAt: Date.now() }).catch(() => {});
        opts.onMissedTimeout?.();
        opts.onStatusChange('missed');
        this.cleanup();
      }
    }, 45_000);

    this.unsubs.push(
      onSnapshot(callRef, async (snap) => {
        if (!snap.exists() || this.cleaned) return;
        const data = snap.data() as CallDoc;
        if (data.status === 'ringing' || data.calleeAckAt) {
          acked = true;
          if (this.noAckTimer) {
            window.clearTimeout(this.noAckTimer);
            this.noAckTimer = null;
          }
          if (!data.answer) {
            opts.onStatusChange('ringing', data.holdBy ?? null);
          }
        }
        if (
          data.status === 'declined' ||
          data.status === 'busy' ||
          data.status === 'offline' ||
          data.status === 'ended' ||
          data.status === 'missed'
        ) {
          opts.onStatusChange(data.status, null);
          this.cleanup();
          return;
        }
        if (data.answer && !this.pc.currentRemoteDescription) {
          acked = true;
          if (this.noAckTimer) {
            window.clearTimeout(this.noAckTimer);
            this.noAckTimer = null;
          }
          if (this.ringTimer) {
            window.clearTimeout(this.ringTimer);
            this.ringTimer = null;
          }
          try {
            await this.pc.setRemoteDescription(new RTCSessionDescription(data.answer));
            await this.flushQueuedCandidates();
            opts.onStatusChange('connected', data.holdBy ?? null);
          } catch {
            opts.onConnectionFailed('Could not establish call audio/video.');
          }
        } else if (data.holdBy !== undefined && this.pc.currentRemoteDescription) {
          opts.onStatusChange('connected', data.holdBy ?? null);
        }
      })
    );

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
    onStatusChange: (status: CallStatus, holdBy?: string | null) => void;
    onConnectionFailed: (message: string) => void;
    onStats?: (stats: CallStats) => void;
    onReaction?: (emoji: string) => void;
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

    if (opts.callDoc.offer) {
      await this.pc.setRemoteDescription(new RTCSessionDescription(opts.callDoc.offer));
      await this.flushQueuedCandidates();
    }

    const answer = await this.pc.createAnswer();
    const tunedAnswerSdp = tuneOpusLowLatencySdp(answer.sdp);
    await this.pc.setLocalDescription({ type: answer.type, sdp: tunedAnswerSdp });

    await updateDoc(callRef, {
      answer: { type: answer.type, sdp: tunedAnswerSdp },
      status: 'answered',
      calleeAckAt: serverTimestamp(),
    });

    this.unsubs.push(
      onSnapshot(callRef, (snap) => {
        if (!snap.exists() || this.cleaned) return;
        const data = snap.data() as CallDoc;
        if (data.status === 'ended' || data.status === 'declined' || data.status === 'missed') {
          opts.onStatusChange(data.status, null);
          this.cleanup();
          return;
        }
        if (data.holdBy !== undefined) {
          opts.onStatusChange('connected', data.holdBy ?? null);
        }
      })
    );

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

  setHoldLocal(onHold: boolean): void {
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !onHold;
    });
    this.remoteStream.getAudioTracks().forEach((t) => {
      t.enabled = !onHold;
    });
    if (db) {
      void updateDoc(doc(db, 'calls', this.callId), {
        holdBy: onHold ? (this.callId ? 'local' : null) : null,
      }).catch(() => {});
    }
  }

  async setHoldBy(uid: string | null): Promise<void> {
    const held = Boolean(uid);
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !held;
    });
    this.remoteStream.getAudioTracks().forEach((t) => {
      t.enabled = !held;
    });
    if (db) {
      await updateDoc(doc(db, 'calls', this.callId), { holdBy: uid }).catch(() => {});
    }
  }

  async flipCamera(front: boolean): Promise<void> {
    if (!this.localStream) return;
    const newStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: front ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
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
    if (this.noAckTimer) {
      window.clearTimeout(this.noAckTimer);
      this.noAckTimer = null;
    }
    if (this.ringTimer) {
      window.clearTimeout(this.ringTimer);
      this.ringTimer = null;
    }
    if (this.statsTimer) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    try {
      this.dataChannel?.close();
    } catch {
      // Ignore
    }
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    try {
      this.pc.close();
    } catch {
      // Ignore
    }
  }
}

export async function acknowledgeCallRinging(callId: string): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'calls', callId), {
    status: 'ringing',
    calleeAckAt: serverTimestamp(),
  }).catch(() => {});
}

export async function markCallBusy(callId: string): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'calls', callId), {
    status: 'busy',
    endedAt: Date.now(),
  }).catch(() => {});
}

export async function declineIncomingCall(callId: string): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'calls', callId), {
    status: 'declined',
    endedAt: Date.now(),
  }).catch(() => {});
}

/** Plays a gentle synthetic incoming ringtone using Web Audio API */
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
      // Autoplay blocked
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

/** Classic dual-tone ringback played when callee is acknowledged ringing */
export function startWebAudioRingback(): () => void {
  let stopped = false;
  let timer: number | null = null;
  let ctx: AudioContext | null = null;

  const playPulse = () => {
    if (stopped) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!ctx) ctx = new AudioCtx();
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const gain = ctx.createGain();
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(440, ctx.currentTime);
      o2.frequency.setValueAtTime(480, ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.1);
      o1.connect(gain);
      o2.connect(gain);
      gain.connect(ctx.destination);
      o1.start();
      o2.start();
      o1.stop(ctx.currentTime + 1.15);
      o2.stop(ctx.currentTime + 1.15);
    } catch {
      // Ignore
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

/** Soft intermittent hold chime played when on hold */
export function startHoldChime(): () => void {
  let stopped = false;
  let timer: number | null = null;
  let ctx: AudioContext | null = null;

  const beep = () => {
    if (stopped) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!ctx) ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.28);
    } catch {
      // Ignore
    }
  };

  beep();
  timer = window.setInterval(beep, 6500);
  return () => {
    stopped = true;
    if (timer) window.clearInterval(timer);
    if (ctx) void ctx.close().catch(() => {});
  };
}
