import React, { useEffect, useState } from 'react';
import { Check, Copy, Lock, ShieldCheck, X } from 'lucide-react';
import { computeSafetyCode } from '../../services/e2eeService';
import { useApp } from '../../context/AppContext';
import type { UserProfile } from '../../types';

interface SecurityCodeModalProps {
  open: boolean;
  onClose: () => void;
  peer: UserProfile | null;
}

export const SecurityCodeModal: React.FC<SecurityCodeModalProps> = ({ open, onClose, peer }) => {
  const { e2eeIdentity, pushBackHandler, showToast } = useApp();
  const [code, setCode] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    return pushBackHandler(onClose);
  }, [open, pushBackHandler, onClose]);

  useEffect(() => {
    if (!open || !peer?.e2ee?.publicKeyJwk || !e2eeIdentity?.publicKeyJwk) {
      setCode('');
      return;
    }
    let active = true;
    computeSafetyCode(e2eeIdentity.publicKeyJwk, peer.e2ee.publicKeyJwk)
      .then((res) => {
        if (active) setCode(res);
      })
      .catch(() => {
        if (active) setCode('');
      });
    return () => {
      active = false;
    };
  }, [open, peer, e2eeIdentity]);

  if (!open || !peer) return null;

  const handleCopy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Ignore
    }
    setCopied(true);
    showToast('Security code copied');
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl animate-slide-up dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950">
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <h2 className="text-base font-extrabold text-[#1F2937] dark:text-white">
              Verify Security Code
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close security code"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Compare this 60-digit safety code with{' '}
          <span className="font-bold text-[#1F2937] dark:text-white">@{peer.username}</span>. If it matches, your chat is end-to-end encrypted.
        </p>

        {code ? (
          <div className="my-5 rounded-2xl border border-slate-200 bg-[#F4F5F7] p-4 dark:border-slate-700 dark:bg-slate-800">
            <div className="grid grid-cols-3 gap-x-2 gap-y-2.5 font-mono text-sm font-bold tracking-wider text-[#1F2937] dark:text-teal-200">
              {code.split(' ').map((chunk, i) => (
                <span key={i}>{chunk}</span>
              ))}
            </div>
          </div>
        ) : (
          <div className="my-5 flex flex-col items-center gap-2 rounded-2xl bg-amber-50 p-4 text-xs text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            <Lock className="h-5 w-5" />
            Waiting for @{peer.username} to update Morsiv and publish an encryption key.
          </div>
        )}

        {code && (
          <button
            type="button"
            onClick={handleCopy}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied!' : 'Copy Code'}
          </button>
        )}
      </div>
    </div>
  );
};
