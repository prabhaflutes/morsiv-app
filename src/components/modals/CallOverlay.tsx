import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bluetooth,
  FlipHorizontal2,
  Headphones,
  Lock,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Phone,
  PhoneCall,
  PhoneOff,
  PictureInPicture2,
  Play,
  RefreshCw,
  ShieldCheck,
  Smile,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';
import { SecurityCodeModal } from './SecurityCodeModal';
import type { AudioRoute } from '../../types';

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

type PipCorner = 'tr' | 'tl' | 'br' | 'bl';
const CALL_REACTIONS = ['❤️', '👍', '😂', '👏'];

const SignalBars: React.FC<{ bars: 0 | 1 | 2 | 3 }> = ({ bars }) => (
  <span className="inline-flex items-end gap-[2px] h-3.5" aria-hidden="true">
    <span className={`w-[3px] h-1.5 rounded-full ${bars >= 1 ? 'bg-emerald-400' : 'bg-white/25'}`} />
    <span className={`w-[3px] h-2.5 rounded-full ${bars >= 2 ? 'bg-emerald-400' : 'bg-white/25'}`} />
    <span className={`w-[3px] h-3.5 rounded-full ${bars >= 3 ? 'bg-emerald-400' : 'bg-white/25'}`} />
  </span>
);

export const CallOverlay: React.FC = () => {
  const {
    state,
    incomingCall,
    callSession,
    localStream,
    remoteStream,
    callStats,
    audioRoutes,
    callMinimized,
    setCallMinimized,
    lastCallReaction,
    acceptCall,
    declineCall,
    endCall,
    toggleCallMute,
    toggleCallCamera,
    flipCallCamera,
    toggleHold,
    setAudioRoute,
    toggleMirrorFront,
    switchCallType,
    sendCallReaction,
    enterPip,
    sendMessageToCallPeer,
    callAgain,
  } = useApp();

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const [elapsedSec, setElapsedSec] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [statsOpen, setStatsOpen] = useState(false);
  const [routeSheetOpen, setRouteSheetOpen] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [videoFit, setVideoFit] = useState<'cover' | 'contain'>('cover');
  const [pipCorner, setPipCorner] = useState<PipCorner>('tr');

  const peerUser = useMemo(
    () => (callSession ? state.users.find((u) => u.id === callSession.peerId) ?? null : null),
    [state.users, callSession]
  );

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
    if (localStream) el.play().catch(() => {});
  }, [localStream, callSession?.callId, callSession?.type, callMinimized]);

  // Attach remote stream to BOTH <video> and dedicated zero-buffer <audio preload="none">
  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
      if (remoteStream) remoteVideoRef.current.play().catch(() => {});
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
      if (remoteStream) remoteAudioRef.current.play().catch(() => {});
    }
  }, [remoteStream, callSession?.callId, callSession?.type, callMinimized]);

  // Auto-hide controls on active connected video call after 4.5s
  const bumpControls = () => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    if (callSession?.type === 'video' && callSession?.status === 'connected' && !routeSheetOpen && !statsOpen && !reactionsOpen) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 4500);
    }
  };

  useEffect(() => {
    if (callSession?.type !== 'video' || callSession?.status !== 'connected') {
      setControlsVisible(true);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      return;
    }
    bumpControls();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [callSession?.type, callSession?.status, routeSheetOpen, statsOpen, reactionsOpen]);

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
            {incomingCall.callerHandle
              ? incomingCall.callerHandle.startsWith('@')
                ? incomingCall.callerHandle
                : `@${incomingCall.callerHandle}`
              : '@morsiv_user'}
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

  if (!callSession) return null;

  const isVideo = callSession.type === 'video';
  const isConnected = callSession.status === 'connected';
  const isTerminalUnreached =
    callSession.status === 'offline' ||
    callSession.status === 'busy' ||
    callSession.status === 'missed';
  const heldByMe = Boolean(callSession.holdBy && callSession.holdBy === state.currentUser?.id);
  const heldByPeer = Boolean(callSession.holdBy && callSession.holdBy !== state.currentUser?.id);

  const statusLabel = callSession.error
    ? 'Could not connect'
    : callSession.status === 'connected'
      ? heldByMe
        ? 'Call on hold'
        : heldByPeer
          ? `${callSession.peerName} put call on hold`
          : formatElapsed(elapsedSec)
      : callSession.status === 'calling'
        ? 'Calling...'
        : callSession.status === 'ringing'
          ? callSession.direction === 'outgoing'
            ? 'Ringing...'
            : 'Connecting...'
          : callSession.status === 'offline'
            ? callSession.direction === 'outgoing'
              ? "Offline · Can't reach right now"
              : 'Offline · Not reached'
            : callSession.status === 'busy'
              ? 'On another call'
              : callSession.status === 'missed'
                ? 'No answer'
                : callSession.status;

  const hasExternalRoute =
    audioRoutes.routes.includes('bluetooth') || audioRoutes.routes.includes('headset');

  const handleAudioRoutePress = () => {
    if (hasExternalRoute) {
      setRouteSheetOpen(true);
    } else {
      const next: AudioRoute = audioRoutes.active === 'speaker' ? 'earpiece' : 'speaker';
      void setAudioRoute(next);
    }
  };

  const AudioRouteIcon =
    audioRoutes.active === 'bluetooth'
      ? Bluetooth
      : audioRoutes.active === 'headset'
        ? Headphones
        : audioRoutes.active === 'speaker'
          ? Volume2
          : VolumeX;

  const pipPosCls: Record<PipCorner, string> = {
    tr: 'top-24 right-4',
    tl: 'top-24 left-4',
    br: 'bottom-36 right-4',
    bl: 'bottom-36 left-4',
  };

  const handlePipTouchStart = (e: React.TouchEvent | React.MouseEvent) => {
    const pt = 'touches' in e ? e.touches[0] : e;
    dragStartRef.current = { x: pt.clientX, y: pt.clientY };
  };
  const handlePipTouchEnd = (e: React.TouchEvent | React.MouseEvent) => {
    if (!dragStartRef.current) return;
    const pt = 'changedTouches' in e ? e.changedTouches[0] : e;
    const dx = Math.abs(pt.clientX - dragStartRef.current.x);
    const dy = Math.abs(pt.clientY - dragStartRef.current.y);
    dragStartRef.current = null;
    if (dx > 18 || dy > 18) {
      const isRight = pt.clientX > window.innerWidth / 2;
      const isBottom = pt.clientY > window.innerHeight / 2;
      setPipCorner(`${isBottom ? 'b' : 't'}${isRight ? 'r' : 'l'}` as PipCorner);
    }
  };

  // 2. Minimized Floating In-App Pill
  if (callMinimized) {
    return (
      <>
        <audio ref={remoteAudioRef} autoPlay playsInline preload="none" className="hidden" />
        <div
          onClick={() => setCallMinimized(false)}
          className="safe-top fixed right-3 left-3 top-2 z-[80] mx-auto flex max-w-md cursor-pointer items-center justify-between gap-2 rounded-full border border-teal-400/30 bg-[#0F172A]/95 px-3 py-2 text-white shadow-2xl backdrop-blur-md animate-fade-in"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0EA5A4] text-xs font-extrabold">
              {callSession.peerInitial}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold">{callSession.peerName}</p>
              <p className="truncate text-[10.5px] font-semibold text-teal-300">{statusLabel}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={toggleCallMute}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full ${
                callSession.muted ? 'bg-white text-slate-900' : 'bg-white/15 text-white'
              }`}
              aria-label="Toggle mute"
            >
              {callSession.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void endCall()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-rose-500 text-white"
              aria-label="End call"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      </>
    );
  }

  // 3. Full Active Call Overlay
  return (
    <>
      <div
        className="fixed inset-0 z-[80] flex flex-col bg-[#0F172A] text-white animate-fade-in"
        onClick={() => {
          if (isVideo && isConnected) {
            if (controlsVisible) setControlsVisible(false);
            else bumpControls();
          }
        }}
      >
        {/* Dedicated zero-buffer hidden audio element guarantees low-latency output on Android WebView */}
        <audio ref={remoteAudioRef} autoPlay playsInline preload="none" className="hidden" />

        {/* Remote Video Surface */}
        {isVideo && (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className={`absolute inset-0 h-full w-full ${
              videoFit === 'contain' ? 'object-contain bg-black' : 'object-cover'
            } ${remoteStream ? 'opacity-100' : 'opacity-0'}`}
          />
        )}

        {/* Fallback gradient backdrop */}
        {(!isVideo || !remoteStream) && (
          <div className="absolute inset-0 bg-gradient-to-b from-[#0E7490]/90 via-[#1E293B] to-[#0F172A]" />
        )}

        {/* Top Overlay Header */}
        <div
          className={`safe-top relative z-20 flex items-center justify-between gap-2 px-4 pt-2 pb-2 transition-opacity duration-200 ${
            controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCallMinimized(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/30 backdrop-blur-md active:scale-95"
              aria-label="Minimize call"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
            {isVideo && (
              <button
                type="button"
                onClick={() => void enterPip()}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/30 backdrop-blur-md active:scale-95"
                aria-label="Picture in picture"
              >
                <PictureInPicture2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSecurityOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1.5 text-[10.5px] font-bold backdrop-blur-md active:scale-95"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
            E2EE
          </button>

          <div className="relative flex items-center gap-1.5">
            {isConnected && (
              <button
                type="button"
                onClick={() => setStatsOpen((v) => !v)}
                className="inline-flex h-9 items-center gap-1 rounded-full bg-black/30 px-2.5 backdrop-blur-md"
                aria-label="Network quality"
              >
                <SignalBars bars={callStats?.bars ?? 2} />
                {callStats?.rttMs != null && (
                  <span className="text-[10px] font-bold text-white/90">{callStats.rttMs}ms</span>
                )}
              </button>
            )}
            {statsOpen && (
              <div className="absolute right-0 top-11 w-44 rounded-2xl border border-white/15 bg-slate-900/95 p-3 text-left text-[11px] shadow-2xl backdrop-blur-md">
                <p className="font-bold text-teal-300">Call Quality</p>
                <p className="mt-1 text-white/85">
                  Latency:{' '}
                  <strong>
                    {callStats?.rttMs != null ? `${callStats.rttMs} ms` : 'Measuring...'}
                  </strong>
                </p>
                <p className="text-white/85">
                  Packet loss: <strong>{callStats?.packetLossPct ?? 0}%</strong>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Error banner if media/Firestore failed */}
        {callSession.error && (
          <div
            className="relative z-20 mx-auto mt-2 w-[90%] max-w-xs rounded-2xl border border-rose-300/40 bg-rose-600/95 px-4 py-3 text-center text-xs font-semibold leading-snug shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            {callSession.error}
          </div>
        )}

        {/* Floating Reaction Burst */}
        {lastCallReaction && (
          <div
            key={lastCallReaction.id}
            className="pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 animate-bounce text-6xl drop-shadow-2xl"
          >
            {lastCallReaction.emoji}
          </div>
        )}

        {/* Center Peer Identity */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
          {(!isVideo || !remoteStream) && (
            <>
              <div className="relative mb-5">
                {(callSession.status === 'calling' || callSession.status === 'ringing') && (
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
              <p
                className={`mt-3 rounded-full px-4 py-1.5 text-sm font-bold backdrop-blur-sm ${
                  heldByMe || heldByPeer
                    ? 'bg-amber-500/30 text-amber-200'
                    : isTerminalUnreached
                      ? 'bg-slate-800/70 text-slate-200'
                      : 'bg-black/25 text-white'
                }`}
              >
                {statusLabel}
              </p>

              {/* Offline / Busy / Missed Action Buttons */}
              {isTerminalUnreached && (
                <div
                  className="mt-6 flex items-center gap-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={sendMessageToCallPeer}
                    className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-md active:scale-95"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Send message
                  </button>
                  <button
                    type="button"
                    onClick={callAgain}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0EA5A4] px-4 py-2.5 text-xs font-bold text-white shadow-lg active:scale-95"
                  >
                    <PhoneCall className="h-4 w-4" />
                    Call again
                  </button>
                </div>
              )}
            </>
          )}

          {isVideo && remoteStream && (
            <div
              className={`mt-auto mb-3 rounded-full px-3.5 py-1 text-xs font-bold backdrop-blur-md transition-opacity ${
                heldByMe || heldByPeer ? 'bg-amber-500/75' : 'bg-black/45'
              } ${controlsVisible || heldByMe || heldByPeer ? 'opacity-100' : 'opacity-0'}`}
            >
              {callSession.peerName} • {statusLabel}
            </div>
          )}
        </div>

        {/* Draggable 4-Corner Local PiP Preview */}
        {isVideo && (
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handlePipTouchStart}
            onTouchEnd={handlePipTouchEnd}
            onMouseDown={handlePipTouchStart}
            onMouseUp={handlePipTouchEnd}
            className={`absolute z-20 h-36 w-24 cursor-grab overflow-hidden rounded-2xl border-2 border-white/40 bg-slate-900 shadow-2xl transition-all duration-200 active:cursor-grabbing ${pipPosCls[pipCorner]}`}
          >
            <video
              ref={localVideoRef}
              muted
              autoPlay
              playsInline
              className={`h-full w-full object-cover ${
                callSession.frontCamera && callSession.mirrorFront ? 'scale-x-[-1]' : ''
              } ${callSession.cameraOff ? 'opacity-0' : 'opacity-100'}`}
            />
            {callSession.cameraOff && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-800 text-[10px] font-bold text-slate-300">
                Cam Off
              </div>
            )}
            <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-white/90">
              You
            </span>
          </div>
        )}

        {/* Quick Reactions Popover */}
        {reactionsOpen && (
          <div
            className="relative z-30 mx-auto mb-2 flex items-center gap-2 rounded-full border border-white/15 bg-slate-900/90 px-3 py-1.5 shadow-2xl backdrop-blur-md"
            onClick={(e) => e.stopPropagation()}
          >
            {CALL_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  sendCallReaction(emoji);
                  setReactionsOpen(false);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-full text-xl transition hover:bg-white/15 active:scale-125"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {/* Bottom Controls */}
        <div
          className={`safe-bottom relative z-20 space-y-3 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-4 pt-4 pb-6 transition-opacity duration-200 ${
            controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Secondary quick row for active calls */}
          {isConnected && (
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void toggleHold()}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold backdrop-blur-md ${
                  heldByMe ? 'bg-amber-400 text-slate-900' : 'bg-white/15 text-white'
                }`}
              >
                {heldByMe ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {heldByMe ? 'Resume' : 'Hold'}
              </button>

              <button
                type="button"
                onClick={() => setReactionsOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md"
              >
                <Smile className="h-3.5 w-3.5" />
                React
              </button>

              {isVideo ? (
                <>
                  <button
                    type="button"
                    onClick={toggleMirrorFront}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold backdrop-blur-md ${
                      callSession.mirrorFront ? 'bg-white/25 text-teal-200' : 'bg-white/15 text-white'
                    }`}
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                    Mirror
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoFit((f) => (f === 'cover' ? 'contain' : 'cover'))}
                    className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    {videoFit === 'cover' ? 'Fit' : 'Fill'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void switchCallType('video')}
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md"
                >
                  <Video className="h-3.5 w-3.5" />
                  Video
                </button>
              )}
            </div>
          )}

          {/* Primary action row */}
          <div className="flex items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={handleAudioRoutePress}
              className={`inline-flex h-12 w-12 items-center justify-center rounded-full backdrop-blur-md transition active:scale-95 ${
                audioRoutes.active === 'speaker'
                  ? 'bg-white text-slate-900'
                  : 'bg-white/20 text-white'
              }`}
              aria-label="Audio output"
            >
              <AudioRouteIcon className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={toggleCallMute}
              className={`inline-flex h-12 w-12 items-center justify-center rounded-full backdrop-blur-md transition active:scale-95 ${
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
                  className={`inline-flex h-12 w-12 items-center justify-center rounded-full backdrop-blur-md transition active:scale-95 ${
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
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition active:scale-95"
                  aria-label="Flip front/back camera"
                >
                  <RefreshCw className="h-5 w-5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => void endCall()}
              className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-rose-500 text-white shadow-xl shadow-rose-900/50 transition active:scale-95"
              aria-label="End call"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
          </div>

          {isVideo && isConnected && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => void switchCallType('audio')}
                className="text-[11px] font-semibold text-white/70 underline-offset-2 hover:text-white"
              >
                Switch to Voice-Only
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Audio Route Picker Sheet */}
      {routeSheetOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 backdrop-blur-xs"
          onClick={() => setRouteSheetOpen(false)}
        >
          <div
            className="safe-bottom w-full max-w-md rounded-t-3xl bg-white p-5 text-[#1F2937] shadow-2xl dark:bg-slate-900 dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Audio Output</h3>
              <button
                type="button"
                onClick={() => setRouteSheetOpen(false)}
                className="rounded-full p-1 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-1.5">
              {audioRoutes.routes.map((route) => {
                const label =
                  route === 'bluetooth'
                    ? audioRoutes.bluetoothName || 'Bluetooth Audio'
                    : route === 'headset'
                      ? 'Wired Headphones'
                      : route === 'speaker'
                        ? 'Speaker'
                        : 'Earpiece';
                const Icon =
                  route === 'bluetooth'
                    ? Bluetooth
                    : route === 'headset'
                      ? Headphones
                      : route === 'speaker'
                        ? Volume2
                        : Phone;
                const active = audioRoutes.active === route;
                return (
                  <button
                    key={route}
                    type="button"
                    onClick={() => {
                      void setAudioRoute(route);
                      setRouteSheetOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-sm font-bold ${
                      active
                        ? 'bg-[#E6F6F6] text-[#0D6E68] dark:bg-teal-950/60 dark:text-teal-300'
                        : 'bg-[#F4F5F7] text-[#1F2937] dark:bg-slate-800 dark:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <Icon className="h-4.5 w-4.5" />
                      {label}
                    </span>
                    {active && <span className="text-[11px]">Active</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Verify E2EE Safety Code Modal */}
      <SecurityCodeModal
        open={securityOpen}
        onClose={() => setSecurityOpen(false)}
        peer={peerUser}
      />
    </>
  );
};
