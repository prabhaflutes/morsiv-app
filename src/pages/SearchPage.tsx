import React, { useMemo, useState } from 'react';
import {
  Clock,
  Globe,
  History,
  IdCard,
  Lock,
  MessageCircle,
  Phone,
  ScanLine,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { IdCardModal } from '../components/modals/IdCardModal';
import {
  clearRecentSearches,
  readRecentSearches,
  saveRecentSearch,
} from '../services/localCache';
import { formatUserPresence } from '../services/presenceService';
import type { UserProfile } from '../types';

export const SearchPage: React.FC = () => {
  const {
    state,
    openOrCreateDirectChat,
    openUserProfile,
    sendFriendRequest,
    cancelFriendRequest,
    startCall,
    setQrScannerOpen,
    showToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [idModalOpen, setIdModalOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => readRecentSearches());

  const normalized = query.trim().toLowerCase().replace(/^[@#]/, '');
  const hasMinQuery = normalized.length >= 2;
  const me = state.currentUser;
  const blockedIds = useMemo(() => new Set(me?.blockedUserIds ?? []), [me?.blockedUserIds]);

  const commitRecent = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecent(saveRecentSearch(clean));
  };

  // Search-only discovery: NEVER list all users by default when query < 2 chars
  const peopleResults = useMemo(() => {
    if (!hasMinQuery || !me) return [];
    return state.users
      .filter((u) => {
        if (u.id === me.id) return false;
        if (blockedIds.has(u.id)) return false;
        const findPref = u.settings?.privacy?.whoCanFindMe ?? 'everyone';
        if (findPref === 'friends' && !u.isFriend) return false;
        if (findPref === 'id_only' && !u.isFriend && u.numericId !== normalized) return false;
        return (
          (u.fullNameLower ?? u.name.toLowerCase()).includes(normalized) ||
          (u.usernameLower ?? u.username.toLowerCase()).includes(normalized) ||
          u.numericId.includes(normalized)
        );
      })
      .slice(0, 25);
  }, [state.users, me, blockedIds, normalized, hasMinQuery]);

  // Existing accepted contacts shown only when search bar is empty
  const myContacts = useMemo(() => {
    if (!me) return [];
    return state.users.filter((u) => u.isFriend && !blockedIds.has(u.id)).slice(0, 20);
  }, [state.users, me, blockedIds]);

  const handleClearRecent = () => {
    clearRecentSearches();
    setRecent([]);
    showToast('Recent searches cleared');
  };

  const renderUserRow = (u: UserProfile) => {
    const isPriv = Boolean(u.isPrivateProfile ?? u.settings?.privacy?.isPrivateProfile);
    const canMsgDirect = u.isFriend || !isPriv;
    const presence = formatUserPresence(u);
    return (
      <div
        key={u.id}
        className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
      >
        <button
          type="button"
          onClick={() => {
            if (hasMinQuery) commitRecent(query);
            openUserProfile(u.id);
          }}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <Avatar
            initial={u.initial}
            bg={u.avatarBg}
            ink={u.avatarInk}
            photoUrl={u.photoUrl}
            size="md"
            online={presence.isOnline}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-sm font-bold text-[#1F2937] dark:text-white">
                {u.name}
              </p>
              {isPriv ? (
                <Lock className="h-3 w-3 shrink-0 text-amber-500" />
              ) : (
                <Globe className="h-3 w-3 shrink-0 text-teal-500" />
              )}
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              @{u.username} • #{u.numericId}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {canMsgDirect ? (
            <>
              <button
                type="button"
                onClick={() => {
                  if (hasMinQuery) commitRecent(query);
                  void openOrCreateDirectChat(u.id);
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950"
                aria-label={`Message ${u.name}`}
                title="Direct Message"
              >
                <MessageCircle className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void startCall(u, 'audio')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F4F5F7] text-[#1F2937] dark:bg-slate-800 dark:text-white"
                aria-label={`Call ${u.name}`}
                title="Voice Call"
              >
                <Phone className="h-3.5 w-3.5" />
              </button>
            </>
          ) : u.hasPendingOutgoing ? (
            <button
              type="button"
              onClick={() => void cancelFriendRequest(u.id)}
              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
            >
              <Clock className="h-3 w-3" />
              Requested
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void sendFriendRequest(u)}
              className="inline-flex items-center gap-1 rounded-full bg-[#0EA5A4] px-3 py-1.5 text-[11px] font-bold text-white"
            >
              <UserPlus className="h-3 w-3" />
              Request
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col bg-white dark:bg-slate-950">
      <header className="safe-top border-b border-slate-100 bg-white px-4 pb-3 pt-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#1F2937] dark:text-white">
              Search
            </h1>
            <p className="text-[11px] font-medium text-slate-400">
              Find people by name, @username, or #ID
            </p>
          </div>
          {me && (
            <button
              type="button"
              onClick={() => setIdModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F6F6] px-3 py-1.5 text-xs font-bold text-[#0EA5A4] dark:bg-teal-950"
            >
              <IdCard className="h-3.5 w-3.5" />
              #{me.numericId}
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitRecent(query);
          }}
          className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3 py-2.5 focus-within:border-[#0EA5A4] focus-within:bg-white dark:border-slate-700 dark:bg-slate-900"
        >
          <Search className="h-4.5 w-4.5 shrink-0 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search by name, @username, or #ID`}
            className="w-full bg-transparent text-sm text-[#1F2937] outline-none placeholder:text-slate-400 dark:text-white"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded-full p-1 text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setQrScannerOpen(true)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0EA5A4] text-white shadow-2xs transition active:scale-95"
            aria-label="Scan QR Code"
            title="Scan Morsiv QR"
          >
            <ScanLine className="h-4 w-4" />
          </button>
        </form>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-24 pt-4 space-y-5">
        {!hasMinQuery ? (
          <>
            {/* Clean empty-state prompt (ZERO auto-listed strangers!) */}
            <div className="rounded-3xl bg-[#F4F5F7]/75 px-5 py-8 text-center dark:bg-slate-900">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F6F6] text-[#0EA5A4] dark:bg-teal-950">
                <Search className="h-6 w-6" />
              </div>
              <p className="text-sm font-extrabold text-[#1F2937] dark:text-white">
                Search by name, @username, or #ID
              </p>
              <p className="mx-auto mt-1 max-w-[260px] text-xs text-slate-500 dark:text-slate-400">
                Type at least 2 characters to find someone on {APP_NAME}, or scan their QR code directly.
              </p>
              <button
                type="button"
                onClick={() => setQrScannerOpen(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#0EA5A4] px-4 py-2 text-xs font-bold text-white shadow-xs active:scale-95"
              >
                <ScanLine className="h-4 w-4" />
                Scan QR Code
              </button>
            </div>

            {recent.length > 0 && (
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
                    <History className="h-3.5 w-3.5" />
                    Recent Searches
                  </span>
                  <button
                    type="button"
                    onClick={handleClearRecent}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recent.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setQuery(term)}
                      className="rounded-full bg-[#F4F5F7] px-3 py-1.5 text-xs font-semibold text-[#1F2937] hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {myContacts.length > 0 && (
              <section>
                <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  Your Contacts ({myContacts.length})
                </h2>
                <div className="space-y-2">{myContacts.map(renderUserRow)}</div>
              </section>
            )}
          </>
        ) : (
          <section>
            <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
              People ({peopleResults.length})
            </h2>
            {peopleResults.length === 0 ? (
              <div className="rounded-2xl bg-[#F4F5F7]/70 px-4 py-8 text-center text-xs text-slate-500 dark:bg-slate-900">
                No users match &ldquo;{query.trim()}&rdquo;. Check the exact @username or 6-digit #ID.
              </div>
            ) : (
              <div className="space-y-2">{peopleResults.map(renderUserRow)}</div>
            )}
          </section>
        )}
      </div>

      <IdCardModal open={idModalOpen} onClose={() => setIdModalOpen(false)} />
    </div>
  );
};
