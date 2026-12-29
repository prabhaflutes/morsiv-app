import React, { useEffect, useState } from 'react';
import {
  Camera,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { APP_NAME } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';

export const CallOverlay: React.FC = () => {
  const { callSession, updateCall, endCall } = useApp();
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!callSession?.active) return;
    setElapsed(0);
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - callSession.startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [callSession?.active, callSession?.startedAt]);

  if (!callSession?.active) return null;

  const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const secs = String(elapsed % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 mx-auto flex max-w-md flex-col justify-between bg-gradient-to-b from-[#1E3A3D] via-[#1B2B33] to-[#162129] p-6 text-white animate-fade-in">
      <div className="flex items-center justify-between pt-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-live-dot" />
          {APP_NAME} {callSession.mode === 'video' ? 'Video' : 'Voice'} • WebRTC Ready
        </span>
        <span className="text-xs font-bold tabular-nums text-white/80">
          {elapsed < 2 ? 'Connecting…' : `${mins}:${secs}`}
        </span>
      </div>

      <div className="flex flex-col items-center text-center">
        <div className="relative">
          <div className="absolute -inset-4 rounded-full bg-[#0EA5A4]/25 blur-xl" />
          <div
            className="relative flex h-28 w-28 items-center justify-center rounded-full border-4 border-white/25 text-4xl font-extrabold shadow-2xl"
            style={{ backgroundColor: callSession.avatarBg, color: callSession.avatarInk }}
          >
            {callSession.initial}
          </div>
        </div>
        <h2 className="mt-6 text-2xl font-extrabold">{callSession.participantName}</h2>
        <p className="mt-1 text-sm font-medium text-teal-200">{callSession.participantHandle}</p>
        <p className="mt-2 rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">
          {callSession.memberCount > 2
            ? `${callSession.memberCount} participants connected`
            : callSession.cameraOff
            ? 'Voice crystal clear'
            : `Camera active • ${callSession.frontCamera ? 'Front' : 'Rear'}`}
        </p>

        {callSession.mode === 'video' && !callSession.cameraOff && (
          <div className="mt-5 flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-xs text-white/90 backdrop-blur-md">
            <Camera className="h-4 w-4 text-teal-300" />
            <span>Preview active (camera feed binds in Phase 2 WebRTC)</span>
          </div>
        )}

        {callSession.memberCount > 2 && (
          <div className="mt-5 flex -space-x-2">
            <Avatar initial="A" bg="#FDE6C9" ink="#7C4A1A" size="sm" ring />
            <Avatar initial="P" bg="#FCE1E8" ink="#7D2F45" size="sm" ring />
            <Avatar initial="K" bg="#DCFCE7" ink="#1E5B3A" size="sm" ring />
          </div>
        )}
      </div>

      <div className="pb-6">
        <div className="flex items-center justify-around rounded-3xl bg-white/10 px-3 py-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => updateCall({ muted: !callSession.muted })}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              callSession.muted ? 'bg-white text-[#1F2937]' : 'bg-white/15 text-white hover:bg-white/25'
            }`}
            aria-label="Toggle mute"
          >
            {callSession.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => updateCall({ speakerOn: !callSession.speakerOn })}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              callSession.speakerOn ? 'bg-white text-[#1F2937]' : 'bg-white/15 text-white hover:bg-white/25'
            }`}
            aria-label="Toggle speaker"
          >
            {callSession.speakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => updateCall({ cameraOff: !callSession.cameraOff, mode: callSession.cameraOff ? 'video' : callSession.mode })}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              !callSession.cameraOff ? 'bg-[#0EA5A4] text-white' : 'bg-white/15 text-white hover:bg-white/25'
            }`}
            aria-label="Toggle camera"
          >
            {callSession.cameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => updateCall({ frontCamera: !callSession.frontCamera })}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Flip camera"
          >
            <RefreshCw className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={endCall}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg hover:bg-rose-600"
            aria-label="End call"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
