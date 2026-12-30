import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  Film,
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
import { SafeImage } from '../components/SafeImage';
import { IdCardModal } from '../components/modals/IdCardModal';
import {
  clearRecentSearches,
  readRecentSearches,
  saveRecentSearch,
} from '../services/localCache';

type FilterTab = 'all' | 'people' | 'posts' | 'shelves';

export const SearchPage: React.FC = () => {
  const {
    state,
    openOrCreateDirectChat,
    openUserProfile,
    sendFriendRequest,
    cancelFriendRequest,
    startCall,
    setQrScannerOpen,
    setActiveTab,
    setLibraryScope,
    setFocusedOpenLibId,
    setFocusedShelfId,
    showToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');
  const [idModalOpen, setIdModalOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => readRecentSearches());

  const normalized = query.trim().toLowerCase().replace(/^[@#]/, '');
  const me = state.currentUser;
  const blockedIds = useMemo(() => new Set(me?.blockedUserIds ?? []), [me?.blockedUserIds]);

  const commitRecent = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecent(saveRecentSearch(clean));
  };

  const peopleResults = useMemo(() => {
    return state.users
      .filter((u) => {
        if (!me || u.id === me.id) return false;
        if (blockedIds.has(u.id)) return false;
        const findPref = u.settings?.privacy?.whoCanFindMe ?? 'everyone';
        if (findPref === 'friends' && !u.isFriend) return false;
        if (findPref === 'id_only' && !u.isFriend) {
          if (!normalized || u.numericId !== normalized) return false;
        }
        if (!normalized) return true;
        return (
          (u.fullNameLower ?? u.name.toLowerCase()).includes(normalized) ||
          (u.usernameLower ?? u.username.toLowerCase()).includes(normalized) ||
          u.numericId.includes(normalized)
        );
      })
      .slice(0, 30);
  }, [state.users, me, blockedIds, normalized]);

  const postResults = useMemo(() => {
    return state.feedPosts
      .filter((p) => {
        if (blockedIds.has(p.authorId)) return false;
        if (!normalized) return p.visibility === 'public' || p.authorId === me?.id;
        const tags = (p.hashtags ?? []).join(' ').toLowerCase();
        return (
          p.caption.toLowerCase().includes(normalized) ||
          p.authorUsername.toLowerCase().includes(normalized) ||
          (p.suggestedBookTitle ?? '').toLowerCase().includes(normalized) ||
          tags.includes(normalized)
        );
      })
      .slice(0, 24);
  }, [state.feedPosts, blockedIds, me?.id, normalized]);

  const shelfResults = useMemo(() => {
    const own = state.myShelves
      .filter((s) => !normalized || s.name.toLowerCase().includes(normalized))
      .map((s) => ({
        kind: 'personal' as const,
        id: s.id,
        title: s.name,
        subtitle: `My Shelf • ${s.items.length} items`,
        cover: s.items[0]?.thumbnail ?? '',
      }));
    const open = state.openLibraries
      .filter(
        (lib) =>
          !normalized ||
          lib.name.toLowerCase().includes(normalized) ||
          lib.topic.toLowerCase().includes(normalized) ||
          lib.description.toLowerCase().includes(normalized)
      )
      .map((lib) => ({
        kind: 'open' as const,
        id: lib.id,
        title: lib.name,
        subtitle: `Open Library • ${lib.topic} • ${lib.items.length} items`,
        cover: lib.coverImage,
      }));
    return [...own, ...open].slice(0, 20);
  }, [state.myShelves, state.openLibraries, normalized]);

  const handleClearRecent = () => {
    clearRecentSearches();
    setRecent([]);
    showToast('Recent searches cleared');
  };

  return (
    <div className="flex h-full flex-col bg-white dark:bg-slate-950">
      {/* Unified Header */}
      <header className="safe-top border-b border-slate-100 bg-white px-4 pb-3 dark:border-slate-800 dark:bg-slate-950">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#1F2937] dark:text-white">
              Search
            </h1>
            <p className="text-[11px] font-medium text-slate-400">
              People, posts, reels & shelves — zero phone numbers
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

        {/* Single Unified Search Bar with QR Scan Button */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitRecent(query);
          }}
          className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3 py-2 focus-within:border-[#0EA5A4] focus-within:bg-white dark:border-slate-700 dark:bg-slate-900"
        >
          <Search className="h-4.5 w-4.5 shrink-0 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${APP_NAME} by name, @username, #ID, posts...`}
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

        {/* Instant Filter Pills */}
        <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'people', label: 'People' },
              { id: 'posts', label: 'Posts & Reels' },
              { id: 'shelves', label: 'Shelves' },
            ] as Array<{ id: FilterTab; label: string }>
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === pill.id
                  ? 'bg-[#0EA5A4] text-white shadow-xs'
                  : 'bg-[#F4F5F7] text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </header>

      {/* Results Body */}
      <div className="flex-1 overflow-y-auto px-4 pb-24 pt-3 space-y-5">
        {/* Recent Searches */}
        {!normalized && recent.length > 0 && (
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

        {/* People Section */}
        {(filter === 'all' || filter === 'people') && (
          <section>
            <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
              People ({peopleResults.length})
            </h2>
            {peopleResults.length === 0 ? (
              <div className="rounded-2xl bg-[#F4F5F7]/70 px-4 py-6 text-center text-xs text-slate-500 dark:bg-slate-900">
                No matching users found. Try a @username, 6-digit #ID, or scan a QR card.
              </div>
            ) : (
              <div className="space-y-2">
                {peopleResults.map((u) => {
                  const isPriv = Boolean(
                    u.isPrivateProfile ?? u.settings?.privacy?.isPrivateProfile
                  );
                  const canMsgDirect = u.isFriend || !isPriv;
                  return (
                    <div
                      key={u.id}
                      className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          commitRecent(query);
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
                          online={u.online}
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
                                commitRecent(query);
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
                })}
              </div>
            )}
          </section>
        )}

        {/* Posts & Reels Section */}
        {(filter === 'all' || filter === 'posts') && (
          <section>
            <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Posts & Reels ({postResults.length})
            </h2>
            {postResults.length === 0 ? (
              <p className="rounded-2xl bg-[#F4F5F7]/70 px-4 py-6 text-center text-xs text-slate-500 dark:bg-slate-900">
                No visible posts match your search.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {postResults.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      commitRecent(query);
                      setActiveTab('feed');
                    }}
                    className="group relative aspect-square overflow-hidden rounded-xl bg-slate-100 text-left dark:bg-slate-800"
                  >
                    <SafeImage src={p.imageUrl} alt={p.caption} className="h-full w-full object-cover" />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-1.5">
                      <p className="truncate text-[9.5px] font-semibold text-white">
                        @{p.authorUsername}
                      </p>
                    </div>
                    {p.mediaType === 'reel' && (
                      <Film className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-white drop-shadow" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Shelves & Open Libraries Section */}
        {(filter === 'all' || filter === 'shelves') && (
          <section>
            <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Shelves & Open Libraries ({shelfResults.length})
            </h2>
            {shelfResults.length === 0 ? (
              <p className="rounded-2xl bg-[#F4F5F7]/70 px-4 py-6 text-center text-xs text-slate-500 dark:bg-slate-900">
                No shelves found.
              </p>
            ) : (
              <div className="space-y-2">
                {shelfResults.map((s) => (
                  <button
                    key={`${s.kind}-${s.id}`}
                    type="button"
                    onClick={() => {
                      commitRecent(query);
                      if (s.kind === 'open') {
                        setLibraryScope('open');
                        setFocusedOpenLibId(s.id);
                      } else {
                        setLibraryScope('mine');
                        setFocusedShelfId(s.id);
                      }
                      setActiveTab('library');
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-100 bg-white p-2.5 text-left shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FBF8F3] text-[#0EA5A4] dark:bg-slate-800">
                      {s.cover ? (
                        <SafeImage src={s.cover} alt={s.title} className="h-full w-full object-cover" />
                      ) : (
                        <BookOpen className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#1F2937] dark:text-white">
                        {s.title}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {s.subtitle}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      <IdCardModal open={idModalOpen} onClose={() => setIdModalOpen(false)} />
    </div>
  );
};
