import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Globe2,
  MessageSquare,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { useApp } from '../context/AppContext';
import type { OpenLibrary } from '../types';
import { Avatar } from '../components/Avatar';
import { QRVisual } from '../components/QRVisual';
import { SafeImage } from '../components/SafeImage';
import { ContributeModal } from '../components/modals/ContributeModal';
import { IdCardModal } from '../components/modals/IdCardModal';

export const SearchPage: React.FC = () => {
  const {
    state,
    dataHydrated,
    sendFriendRequest,
    acceptFriendRequest,
    openOrCreateDirectChat,
    blockUser,
    startCall,
    setActiveTab,
    setOverlayView,
    setLibraryScope,
    setFocusedOpenLibId,
    saveItemToShelf,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'people' | 'open'>('people');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [showFullIdCard, setShowFullIdCard] = useState(false);
  const [contributeLib, setContributeLib] = useState<OpenLibrary | null>(null);

  const me = state.currentUser;
  const blockedSet = useMemo(() => new Set(me?.blockedUserIds ?? []), [me?.blockedUserIds]);

  const filteredPeople = useMemo(() => {
    const raw = query.trim().toLowerCase();
    const q = raw.replace(/^[@#]/, '');
    return state.users.filter((u) => {
      if (u.id === me?.id) return false;
      if (blockedSet.has(u.id)) return false;
      if (!q) return true;
      const nameLower = (u.fullNameLower || u.name || '').toLowerCase();
      const userLower = (u.usernameLower || u.username || '').toLowerCase();
      const idStr = (u.numericId || '').toLowerCase();
      return (
        nameLower.includes(q) ||
        userLower.includes(q) ||
        idStr.includes(q) ||
        (u.bio || '').toLowerCase().includes(q)
      );
    });
  }, [state.users, query, me?.id, blockedSet]);

  const filteredLibs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.openLibraries.filter(
      (lib) =>
        !q ||
        lib.name.toLowerCase().includes(q) ||
        lib.topic.toLowerCase().includes(q) ||
        lib.description.toLowerCase().includes(q)
    );
  }, [state.openLibraries, query]);

  if (!me) return null;

  const myIdLine = `@${me.username} • #${me.numericId}`;

  const handleCopyMyId = async () => {
    try {
      await navigator.clipboard.writeText(myIdLine);
    } catch {
      // Ignore in restricted WebView
    }
    setCopiedId(true);
    showToast(`Copied ${myIdLine}`);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div className="min-h-full bg-white px-4 pt-5 pb-28 dark:bg-slate-950">
      <header className="mb-3.5 flex items-center justify-between">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight text-[#1F2937] dark:text-white">
            Search
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Find friends by name, @username, or #ID
          </p>
        </div>
        <button
          id="btn-open-profile-search"
          type="button"
          onClick={() => setOverlayView('profile')}
          className="rounded-full transition active:scale-95"
          aria-label="Open My Profile"
        >
          <Avatar
            initial={me.initial}
            bg={me.avatarBg}
            ink={me.avatarInk}
            photoUrl={me.photoUrl}
            size="sm"
            online={me.settings?.privacy?.onlineStatus ?? true}
          />
        </button>
      </header>

      {/* Universal Search Input */}
      <div className="flex items-center gap-2.5 rounded-full bg-[#F4F5F7] px-4 py-3 dark:bg-slate-800">
        <Search className="h-[18px] w-[18px] shrink-0 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            tab === 'people'
              ? 'Search by Name, @username, or #ID'
              : 'Search open libraries by topic or title'
          }
          className="w-full bg-transparent text-[14px] text-[#1F2937] placeholder:text-slate-400 outline-none dark:text-white"
        />
      </div>

      {/* Compact "My ID Card" */}
      <section className="mt-4 flex items-center gap-3.5 rounded-3xl border border-slate-200/80 bg-[#FBF8F3] p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setShowFullIdCard(true)}
          className="shrink-0 transition active:scale-95"
          aria-label="Expand QR ID Card"
        >
          <QRVisual seed={`${me.username}:${me.numericId}`} size={68} />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0EA5A4]">
              My {APP_NAME} ID
            </span>
          </div>
          <p className="mt-0.5 truncate text-[15px] font-extrabold text-[#1F2937] dark:text-white">
            {me.name}
          </p>
          <p className="truncate text-[12px] font-semibold text-slate-600 dark:text-slate-300">
            {myIdLine}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMyId}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0EA5A4] px-3 py-1.5 text-[11px] font-bold text-white transition active:scale-95"
            >
              {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedId ? 'Copied!' : 'Copy ID'}
            </button>
            <button
              type="button"
              onClick={() => setOverlayView('profile')}
              className="rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-[#1F2937] shadow-xs dark:bg-slate-800 dark:text-white"
            >
              My Profile
            </button>
          </div>
        </div>
      </section>

      {/* Search Tabs: People | Open Libraries */}
      <div className="mt-4 grid grid-cols-2 rounded-full bg-[#F4F5F7] p-1 dark:bg-slate-800">
        <button
          id="search-tab-people"
          type="button"
          onClick={() => setTab('people')}
          className={`rounded-full py-2 text-[13px] font-bold transition ${
            tab === 'people'
              ? 'bg-[#0EA5A4] text-white shadow-xs'
              : 'text-[#1F2937] dark:text-slate-300'
          }`}
        >
          People
        </button>
        <button
          id="search-tab-open"
          type="button"
          onClick={() => setTab('open')}
          className={`rounded-full py-2 text-[13px] font-bold transition ${
            tab === 'open'
              ? 'bg-[#0EA5A4] text-white shadow-xs'
              : 'text-[#1F2937] dark:text-slate-300'
          }`}
        >
          Open Libraries
        </button>
      </div>

      {/* Results */}
      {tab === 'people' ? (
        <div className="mt-3 space-y-2.5">
          {!dataHydrated ? (
            <div className="space-y-2.5 py-2">
              {[1, 2].map((k) => (
                <div
                  key={k}
                  className="h-24 animate-pulse rounded-3xl bg-[#F4F5F7] dark:bg-slate-800"
                />
              ))}
            </div>
          ) : filteredPeople.length === 0 ? (
            <div className="rounded-3xl bg-[#F4F5F7] px-5 py-12 text-center dark:bg-slate-900">
              <p className="text-sm font-bold text-[#1F2937] dark:text-white">
                {query.trim()
                  ? `No users match “${query}”`
                  : `No other ${APP_NAME} members yet`}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Share your ID card ({myIdLine}) so friends can join and find you here.
              </p>
            </div>
          ) : (
            filteredPeople.map((user) => {
              const incomingReq = state.friendRequests.find(
                (r) => r.status === 'pending' && r.fromUid === user.id && r.toUid === me.id
              );
              return (
                <div
                  key={user.id}
                  className="flex flex-col gap-2.5 rounded-3xl border border-slate-100 bg-[#F4F5F7]/75 p-3.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center gap-3">
                    <Avatar
                      initial={user.initial}
                      bg={user.avatarBg}
                      ink={user.avatarInk}
                      photoUrl={user.photoUrl}
                      size="md"
                      online={user.online}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="truncate text-[15px] font-extrabold text-[#1F2937] dark:text-white">
                        {user.name}
                      </span>
                      <p className="truncate text-[12px] font-semibold text-[#0EA5A4]">
                        @{user.username} • #{user.numericId}
                      </p>
                      <p className="mt-0.5 truncate text-[12px] text-slate-500 dark:text-slate-400">
                        {user.bio}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void blockUser(user.id)}
                      className="rounded-full p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40"
                      aria-label={`Block ${user.name}`}
                      title="Block user"
                    >
                      <UserX className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {user.isFriend ? (
                      <span className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white py-2 text-[12px] font-bold text-[#7A9A7E] ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                        <UserCheck className="h-3.5 w-3.5" /> Friends
                      </span>
                    ) : incomingReq ? (
                      <button
                        type="button"
                        onClick={() => void acceptFriendRequest(incomingReq.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0EA5A4] py-2 text-[12px] font-bold text-white"
                      >
                        <Check className="h-3.5 w-3.5" /> Accept
                      </button>
                    ) : user.hasPendingOutgoing ? (
                      <span className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white py-2 text-[12px] font-bold text-amber-700 ring-1 ring-amber-200 dark:bg-slate-800 dark:ring-amber-900">
                        <Clock className="h-3.5 w-3.5" /> Requested
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void sendFriendRequest(user)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0EA5A4] py-2 text-[12px] font-bold text-white"
                      >
                        <UserPlus className="h-3.5 w-3.5" /> Add Friend
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void openOrCreateDirectChat(user.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white py-2 text-[12px] font-bold text-[#1F2937] shadow-xs hover:bg-slate-50 dark:bg-slate-800 dark:text-white"
                    >
                      <MessageSquare className="h-3.5 w-3.5" /> Message
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        startCall({
                          name: user.name,
                          handle: `@${user.username}`,
                          initial: user.initial,
                          avatarBg: user.avatarBg,
                          avatarInk: user.avatarInk,
                          photoUrl: user.photoUrl,
                          mode: 'voice',
                          memberCount: 2,
                        })
                      }
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E6F6F6] text-[#0EA5A4] hover:bg-[#d1efef] dark:bg-teal-950/70"
                      aria-label={`Call ${user.name}`}
                    >
                      <Phone className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {filteredLibs.length === 0 ? (
            <div className="rounded-3xl bg-[#F4F5F7] px-5 py-12 text-center dark:bg-slate-900">
              <p className="text-sm font-bold text-[#1F2937] dark:text-white">
                No open libraries yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Create the first public community library inside the Library tab.
              </p>
            </div>
          ) : (
            filteredLibs.map((lib) => (
              <div
                key={lib.id}
                className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="relative h-28 w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                  <SafeImage
                    src={lib.coverImage}
                    alt={lib.name}
                    className="h-full w-full object-cover"
                    fallbackLabel={lib.name}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/20 to-transparent" />
                  <span
                    className={`absolute top-2.5 left-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
                      lib.mode === 'approval_required'
                        ? 'bg-amber-400/95 text-[#3D2B0D]'
                        : 'bg-emerald-500/90 text-white'
                    }`}
                  >
                    {lib.mode === 'approval_required' ? (
                      <ShieldCheck className="h-3 w-3" />
                    ) : (
                      <Globe2 className="h-3 w-3" />
                    )}
                    {lib.mode === 'approval_required' ? 'Approval Required' : 'Open for All'}
                  </span>
                  <div className="absolute right-3 bottom-2.5 left-3 text-white">
                    <h3 className="text-base font-extrabold">{lib.name}</h3>
                    <p className="text-[11px] text-white/85">
                      {lib.topic} • {lib.contributorsCount} contributors
                    </p>
                  </div>
                </div>
                <div className="p-3.5">
                  <p className="text-xs text-slate-600 dark:text-slate-300">{lib.description}</p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFocusedOpenLibId(lib.id);
                        setLibraryScope('open');
                        setActiveTab('library');
                      }}
                      className="flex-1 rounded-full bg-[#F4F5F7] py-2 text-xs font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => setContributeLib(lib)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#0EA5A4] py-2 text-xs font-bold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Contribute
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <IdCardModal open={showFullIdCard} onClose={() => setShowFullIdCard(false)} />
      <ContributeModal
        library={contributeLib}
        authorUsername={me.username}
        onClose={() => setContributeLib(null)}
        onSubmit={(payload) => {
          if (!contributeLib) return;
          void saveItemToShelf({ kind: 'open', openLibraryId: contributeLib.id }, payload);
        }}
      />
    </div>
  );
};
