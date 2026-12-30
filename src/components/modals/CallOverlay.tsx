import React, { useEffect, useRef, useState } from 'react';
import {
  Lock,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CallOverlay: React.FC = () => {
  const {
    incomingCall,
    callSession,
    localStream,
    remoteStream,
    acceptCall,
    declineCall,
    endCall,
    toggleCallMute,
    toggleCallCamera,
    flipCallCamera,
  } = useApp();

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Live timer once connected
  useEffect(() => {
    if (!callSession || callSession.status !== 'connected') {
      setElapsedSec(0);
      return;
    }
    const base = callSession.connectedAt ?? Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [callSession?.callId, callSession?.status, callSession?.connectedAt]);

  // Attach local video stream
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    el.srcObject = localStream;
    if (localStream) {
      el.play().catch(() => {});
    }
  }, [localStream, callSession?.callId, callSession?.type]);

  // Attach remote stream to BOTH <video> and <audio> for Android WebView reliability
  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
      if (remoteStream) {
        remoteVideoRef.current.play().catch(() => {});
      }
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
      if (remoteStream) {
        remoteAudioRef.current.play().catch(() => {});
      }
    }
  }, [remoteStream, callSession?.callId, callSession?.type]);

  // 1. Incoming Call Screen (before accepting)
  if (incomingCall && !callSession) {
    return (
      <div className="fixed inset-0 z-[80] flex flex-col items-center justify-between bg-gradient-to-b from-[#0E7490] via-[#0F172A] to-[#0F172A] px-6 py-10 text-white safe-top safe-bottom animate-fade-in">
        <div className="flex flex-col items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold backdrop-blur-md">
            <Lock className="h-3 w-3 text-teal-300" />
            End-to-End Encrypted {incomingCall.type === 'video' ? 'Video' : 'Voice'} Call
          </span>
        </div>

        <div className="flex flex-col items-center text-center">
          <div className="relative mb-6">
            <span className="absolute -inset-4 animate-ping rounded-full bg-[#0EA5A4]/35" />
            <span className="absolute -inset-2 rounded-full bg-[#0EA5A4]/25" />
            <Avatar
              initial={(incomingCall.callerName?.[0] ?? 'M').toUpperCase()}
              bg="#E6F6F6"
              ink="#0EA5A4"
              photoUrl={incomingCall.callerAvatar ?? undefined}
              size="lg"
            />
          </div>
          <h2 className="text-2xl font-extrabold">{incomingCall.callerName}</h2>
          <p className="mt-1 text-sm font-medium text-teal-200">
            @{incomingCall.callerHandle || 'morsiv_user'}
          </p>
          <p className="mt-4 animate-pulse text-sm font-semibold text-white/80">
            Incoming {incomingCall.type === 'video' ? 'video' : 'voice'} call...
          </p>
        </div>

        <div className="flex w-full max-w-xs items-center justify-around pb-4">
          <button
            type="button"
            onClick={() => void declineCall()}
            className="flex flex-col items-center gap-2"
            aria-label="Decline call"
          >
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-rose-500 shadow-lg shadow-rose-900/40 transition active:scale-95">
              <PhoneOff className="h-7 w-7 text-white" />
            </span>
            <span className="text-xs font-bold text-white/85">Decline</span>
          </button>

          <button
            type="button"
            onClick={() => void acceptCall()}
            className="flex flex-col items-center gap-2"
            aria-label="Accept call"
          >
            <span className="inline-flex h-16 w-16 animate-bounce items-center justify-center rounded-full bg-emerald-500 shadow-lg shadow-emerald-900/40 transition active:scale-95">
              {incomingCall.type === 'video' ? (
                <Video className="h-7 w-7 text-white" />
              ) : (
                <Phone className="h-7 w-7 text-white" />
              )}
            </span>
            <span className="text-xs font-bold text-white/85">Accept</span>
          </button>
        </div>
      </div>
    );
  }

  // 2. Active Call Screen (outgoing ringing or connected)
  if (!callSession) return null;

  const isVideo = callSession.type === 'video';
  const statusLabel =
    callSession.error
      ? 'Could not connect'
      : callSession.status === 'connected'
        ? formatElapsed(elapsedSec)
        : callSession.status === 'ringing'
          ? callSession.direction === 'outgoing'
            ? 'Calling...'
            : 'Connecting...'
          : callSession.status;

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#0F172A] text-white animate-fade-in">
      {/* Dedicated hidden audio element guarantees audio output on Android WebView */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Remote Video Surface (full-bleed for video calls) */}
      {isVideo && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={`absolute inset-0 h-full w-full object-cover ${
            remoteStream ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Fallback gradient backdrop for audio calls or before remote video arrives */}
      {(!isVideo || !remoteStream) && (
        <div className="absolute inset-0 bg-gradient-to-b from-[#0E7490]/90 via-[#1E293B] to-[#0F172A]" />
      )}

      {/* Top Overlay Header */}
      <div className="safe-top relative z-10 flex flex-col items-center gap-2 px-5 pt-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 text-[11px] font-bold backdrop-blur-md">
          <Lock className="h-3 w-3 text-teal-300" />
          End-to-End Encrypted
        </span>
        {callSession.error && (
          <div className="w-full max-w-xs rounded-2xl border border-rose-300/40 bg-rose-600/95 px-4 py-3 text-center text-xs font-semibold leading-snug shadow-lg">
            {callSession.error}
          </div>
        )}
      </div>

      {/* Center Peer Identity (always visible for audio, hidden when live remote video takes over) */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
        {(!isVideo || !remoteStream) && (
          <>
            <div className="relative mb-5">
              {callSession.status === 'ringing' && (
                <span className="absolute -inset-3 animate-ping rounded-full bg-[#0EA5A4]/35" />
              )}
              <Avatar
                initial={callSession.peerInitial}
                bg={callSession.peerAvatarBg}
                ink={callSession.peerAvatarInk}
                photoUrl={callSession.peerAvatar}
                size="lg"
              />
            </div>
            <h2 className="text-2xl font-extrabold">{callSession.peerName}</h2>
            <p className="mt-1 text-sm text-teal-200">{callSession.peerHandle}</p>
            <p className="mt-3 rounded-full bg-black/25 px-3.5 py-1 text-sm font-bold backdrop-blur-sm">
              {statusLabel}
            </p>
          </>
        )}

        {isVideo && remoteStream && (
          <div className="mt-auto mb-4 rounded-full bg-black/40 px-3.5 py-1 text-xs font-bold backdrop-blur-md">
            {callSession.peerName} • {statusLabel}
          </div>
        )}
      </div>

      {/* Local PiP Preview (video calls) */}
      {isVideo && (
        <div className="absolute right-4 top-24 z-20 h-36 w-24 overflow-hidden rounded-2xl border-2 border-white/40 bg-slate-900 shadow-2xl">
          <video
            ref={localVideoRef}
            muted
            autoPlay
            playsInline
            className={`h-full w-full object-cover ${
              callSession.frontCamera ? 'scale-x-[-1]' : ''
            } ${callSession.cameraOff ? 'opacity-0' : 'opacity-100'}`}
          />
          {callSession.cameraOff && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-800 text-[10px] font-bold text-slate-300">
              Cam Off
            </div>
          )}
        </div>
      )}

      {/* Bottom Controls */}
      <div className="safe-bottom relative z-10 flex items-center justify-center gap-4 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-6 pt-5 pb-6">
        <button
          type="button"
          onClick={toggleCallMute}
          className={`inline-flex h-13 w-13 items-center justify-center rounded-full backdrop-blur-md transition active:scale-95 ${
            callSession.muted ? 'bg-white text-slate-900' : 'bg-white/20 text-white'
          }`}
          aria-label={callSession.muted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {callSession.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        {isVideo && (
          <>
            <button
              type="button"
              onClick={toggleCallCamera}
              className={`inline-flex h-13 w-13 items-center justify-center rounded-full backdrop-blur-md transition active:scale-95 ${
                callSession.cameraOff ? 'bg-white text-slate-900' : 'bg-white/20 text-white'
              }`}
              aria-label={callSession.cameraOff ? 'Turn camera on' : 'Turn camera off'}
            >
              {callSession.cameraOff ? (
                <VideoOff className="h-5 w-5" />
              ) : (
                <Video className="h-5 w-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void flipCallCamera()}
              className="inline-flex h-13 w-13 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition active:scale-95"
              aria-label="Flip front/back camera"
            >
              <RefreshCw className="h-5 w-5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => void endCall()}
          className="inline-flex h-15 w-15 items-center justify-center rounded-full bg-rose-500 text-white shadow-xl shadow-rose-900/50 transition active:scale-95"
          aria-label="End call"
        >
          <PhoneOff className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
};
