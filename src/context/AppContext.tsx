import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { INITIAL_STATE } from '../data/seed';
import { loadPersistedState, savePersistedState } from '../services/firebase';
import type {
  AppState,
  CallSession,
  ChatMessage,
  LibraryItem,
  LibraryScope,
  LibraryViewMode,
  MediaType,
  NavTab,
  OpenLibrary,
  OpenLibraryMode,
  SharedLibraryCard,
  Shelf,
  SyncDuration,
  SyncPermission,
} from '../types';

export interface ToastNotice {
  id: string;
  message: string;
  tone?: 'teal' | 'gold' | 'slate';
}

interface AppContextValue {
  state: AppState;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  activeChatId: string | null;
  setActiveChatId: (id: string | null) => void;
  libraryView: LibraryViewMode;
  setLibraryView: (v: LibraryViewMode) => void;
  libraryScope: LibraryScope;
  setLibraryScope: (s: LibraryScope) => void;
  focusedShelfId: string | null;
  setFocusedShelfId: (id: string | null) => void;
  focusedOpenLibId: string | null;
  setFocusedOpenLibId: (id: string | null) => void;
  toast: ToastNotice | null;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;
  callSession: CallSession | null;
  startCall: (opts: {
    chatId?: string;
    name: string;
    handle: string;
    initial: string;
    avatarBg: string;
    avatarInk: string;
    mode: 'voice' | 'video';
    memberCount?: number;
  }) => void;
  updateCall: (patch: Partial<CallSession>) => void;
  endCall: () => void;

  // Co-scroll & Feed
  toggleLike: (postId: string) => void;
  addComment: (postId: string, text: string) => void;
  takeCoScrollControl: () => void;
  toggleCoScrollVoice: () => void;
  setCoScrollIndex: (idx: number) => void;
  sendQuickOverlayMessage: (text: string) => void;

  // Chats & Friends
  sendMessage: (chatId: string, text: string) => void;
  sendVoiceNote: (chatId: string, durationSec: number) => void;
  shareCardToChat: (chatId: string, card: SharedLibraryCard) => void;
  openOrCreateDirectChat: (userId: string) => void;
  toggleFriend: (userId: string) => void;
  acceptRequest: (chatId: string, userId: string) => void;

  // Personal & Synced Library
  createShelf: (name: string, plaqueSubtitle?: string) => string;
  renameShelf: (shelfId: string, newName: string) => void;
  updateLibraryItem: (
    shelfId: string,
    itemId: string,
    patch: Partial<Pick<LibraryItem, 'title' | 'spineColor' | 'ribbonColor' | 'note'>>,
    moveToShelfId?: string
  ) => void;
  deleteLibraryItem: (shelfId: string, itemId: string) => void;
  saveItemToShelf: (
    target:
      | { kind: 'personal'; shelfId: string }
      | { kind: 'sync'; groupId: string; shelfId: string }
      | { kind: 'open'; openLibraryId: string },
    item: {
      title: string;
      fullTitle?: string;
      mediaType: MediaType;
      thumbnail: string;
      spineColor: string;
      ribbonColor: string;
      authorUsername: string;
      note?: string;
      duration?: string;
      sourcePostId?: string;
    }
  ) => void;

  // Sync groups
  createOrUpdateSyncGroup: (opts: {
    name: string;
    memberIds: string[];
    duration: SyncDuration;
    permission: SyncPermission;
  }) => string;
  setSyncGroupDuration: (groupId: string, duration: SyncDuration) => void;
  togglePauseSyncGroup: (groupId: string) => void;
  removeMemberFromSyncGroup: (groupId: string, memberId: string) => void;
  addMemberToSyncGroup: (groupId: string, memberId: string) => void;
  unsyncGroup: (groupId: string) => void;

  // Open libraries
  createOpenLibrary: (opts: {
    name: string;
    topic: string;
    description: string;
    mode: OpenLibraryMode;
    coverImage: string;
  }) => string;
  approvePendingItem: (openLibId: string, itemId: string) => void;
  rejectPendingItem: (openLibId: string, itemId: string) => void;
  removeOpenLibraryItem: (openLibId: string, itemId: string) => void;
  findShelfAndItem: (
    shelfId: string,
    itemId: string
  ) => { shelf: Shelf; item: LibraryItem } | null;
  getOpenLibraryById: (id: string) => OpenLibrary | undefined;
}

const AppContext = createContext<AppContextValue | null>(null);

function nowLabel(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(() => loadPersistedState() ?? INITIAL_STATE);
  const [activeTab, setActiveTab] = useState<NavTab>('chats');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [libraryView, setLibraryView] = useState<LibraryViewMode>('simple');
  const [libraryScope, setLibraryScope] = useState<LibraryScope>('mine');
  const [focusedShelfId, setFocusedShelfId] = useState<string | null>(null);
  const [focusedOpenLibId, setFocusedOpenLibId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [callSession, setCallSession] = useState<CallSession | null>(null);

  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  const showToast = useCallback((message: string, tone: ToastNotice['tone'] = 'teal') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 2600);
  }, []);

  const startCall: AppContextValue['startCall'] = useCallback((opts) => {
    setCallSession({
      active: true,
      chatId: opts.chatId,
      participantName: opts.name,
      participantHandle: opts.handle,
      initial: opts.initial,
      avatarBg: opts.avatarBg,
      avatarInk: opts.avatarInk,
      mode: opts.mode,
      memberCount: opts.memberCount ?? 2,
      muted: false,
      speakerOn: true,
      cameraOff: opts.mode === 'voice',
      frontCamera: true,
      startedAt: Date.now(),
    });
  }, []);

  const updateCall = useCallback((patch: Partial<CallSession>) => {
    setCallSession((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const endCall = useCallback(() => {
    setCallSession(null);
    showToast('Call ended', 'slate');
  }, [showToast]);

  // Feed & Co-Scroll
  const toggleLike = useCallback((postId: string) => {
    setState((prev) => ({
      ...prev,
      feedPosts: prev.feedPosts.map((p) =>
        p.id === postId
          ? { ...p, likedByMe: !p.likedByMe, likes: p.likedByMe ? p.likes - 1 : p.likes + 1 }
          : p
      ),
    }));
  }, []);

  const addComment = useCallback((postId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      feedPosts: prev.feedPosts.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: [
                ...p.comments,
                {
                  id: `c-${Date.now()}`,
                  authorUsername: prev.currentUser.username,
                  authorInitial: prev.currentUser.initial,
                  avatarBg: prev.currentUser.avatarBg,
                  avatarInk: prev.currentUser.avatarInk,
                  text: trimmed,
                  timestamp: 'Just now',
                },
              ],
            }
          : p
      ),
    }));
  }, []);

  const takeCoScrollControl = useCallback(() => {
    setState((prev) => {
      const nextIsMe = !prev.coScroll.driverIsMe;
      return {
        ...prev,
        coScroll: {
          ...prev.coScroll,
          driverIsMe: nextIsMe,
          driverName: nextIsMe ? 'You' : 'Arjun',
        },
      };
    });
    showToast('Co-Scroll control updated');
  }, [showToast]);

  const toggleCoScrollVoice = useCallback(() => {
    setState((prev) => ({
      ...prev,
      coScroll: {
        ...prev.coScroll,
        voiceOn: !prev.coScroll.voiceOn,
        muted: prev.coScroll.voiceOn,
      },
    }));
  }, []);

  const setCoScrollIndex = useCallback((idx: number) => {
    setState((prev) => ({
      ...prev,
      coScroll: { ...prev.coScroll, activeIndex: idx },
    }));
  }, []);

  const sendQuickOverlayMessage = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const msgId = `lm-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      coScroll: {
        ...prev.coScroll,
        liveMessages: [
          ...prev.coScroll.liveMessages.slice(-3),
          { id: msgId, sender: 'You', text: trimmed, color: '#0EA5A4' },
        ],
      },
    }));
    window.setTimeout(() => {
      setState((prev) => ({
        ...prev,
        coScroll: {
          ...prev.coScroll,
          liveMessages: prev.coScroll.liveMessages.filter((m) => m.id !== msgId),
        },
      }));
    }, 4500);
  }, []);

  // Chats
  const sendMessage = useCallback((chatId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const msg: ChatMessage = {
      id: `msg-${Date.now()}`,
      senderId: 'me',
      senderName: 'You',
      text: trimmed,
      timestamp: nowLabel(),
      status: 'read',
    };
    setState((prev) => ({
      ...prev,
      chats: prev.chats.map((c) =>
        c.id === chatId
          ? {
              ...c,
              messages: [...c.messages, msg],
              previewText: trimmed,
              previewType: 'text',
              isRead: true,
            }
          : c
      ),
    }));
  }, []);

  const sendVoiceNote = useCallback((chatId: string, durationSec: number) => {
    const waveform = Array.from({ length: 16 }, () => 22 + Math.floor(Math.random() * 68));
    const msg: ChatMessage = {
      id: `vn-${Date.now()}`,
      senderId: 'me',
      senderName: 'You',
      voiceNote: { durationSec: Math.max(1, durationSec), waveform },
      timestamp: nowLabel(),
      status: 'read',
    };
    setState((prev) => ({
      ...prev,
      chats: prev.chats.map((c) =>
        c.id === chatId
          ? {
              ...c,
              messages: [...c.messages, msg],
              previewText: `Voice note • 0:${String(Math.max(1, durationSec)).padStart(2, '0')}`,
              previewType: 'text',
              isRead: true,
            }
          : c
      ),
    }));
  }, []);

  const shareCardToChat = useCallback(
    (chatId: string, card: SharedLibraryCard) => {
      const msg: ChatMessage = {
        id: `sh-${Date.now()}`,
        senderId: 'me',
        senderName: 'You',
        sharedCard: card,
        timestamp: nowLabel(),
        status: 'read',
      };
      setState((prev) => ({
        ...prev,
        chats: prev.chats.map((c) =>
          c.id === chatId
            ? {
                ...c,
                messages: [...c.messages, msg],
                previewText:
                  card.kind === 'shelf' ? `Shared shelf: ${card.title}` : `Shared: ${card.title}`,
                previewType: 'shared_shelf',
                isRead: true,
              }
            : c
        ),
      }));
      showToast(`Sent "${card.title}" to chat`);
    },
    [showToast]
  );

  const openOrCreateDirectChat = useCallback(
    (userId: string) => {
      setState((prev) => {
        const existing = prev.chats.find(
          (c) => !c.isGroup && c.memberIds.includes(userId)
        );
        if (existing) return prev;
        const user = prev.users.find((u) => u.id === userId);
        if (!user) return prev;
        const newChat = {
          id: `chat-${user.id}`,
          isGroup: false,
          name: user.name,
          handle: `@${user.username}`,
          initial: user.initial,
          avatarBg: user.avatarBg,
          avatarInk: user.avatarInk,
          memberIds: ['me', user.id],
          online: user.online,
          folder: 'Friends' as const,
          previewText: 'Start a conversation',
          previewType: 'text' as const,
          messages: [],
        };
        return { ...prev, chats: [newChat, ...prev.chats] };
      });
      setActiveTab('chats');
      setState((prev) => {
        const target = prev.chats.find((c) => !c.isGroup && c.memberIds.includes(userId));
        if (target) setActiveChatId(target.id);
        return prev;
      });
    },
    []
  );

  const toggleFriend = useCallback(
    (userId: string) => {
      setState((prev) => {
        const user = prev.users.find((u) => u.id === userId);
        if (!user) return prev;
        const nextFriend = !user.isFriend;
        showToast(nextFriend ? `Added ${user.name} as a friend` : `Removed ${user.name}`);
        return {
          ...prev,
          users: prev.users.map((u) =>
            u.id === userId ? { ...u, isFriend: nextFriend, isRequest: false } : u
          ),
        };
      });
    },
    [showToast]
  );

  const acceptRequest = useCallback(
    (chatId: string, userId: string) => {
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === userId ? { ...u, isFriend: true, isRequest: false } : u
        ),
        chats: prev.chats.map((c) =>
          c.id === chatId
            ? { ...c, folder: 'Friends', previewType: 'text', previewText: 'You are now friends' }
            : c
        ),
      }));
      showToast('Friend request accepted');
    },
    [showToast]
  );

  // Personal Library CRUD
  const createShelf = useCallback(
    (name: string, plaqueSubtitle?: string) => {
      const id = `shelf-${Date.now()}`;
      setState((prev) => ({
        ...prev,
        myShelves: [
          ...prev.myShelves,
          {
            id,
            name: name.trim() || 'New Shelf',
            plaqueSubtitle: plaqueSubtitle?.trim() || 'Personal Shelf',
            ownerId: 'me',
            items: [],
          },
        ],
      }));
      showToast(`Created shelf "${name.trim()}"`);
      return id;
    },
    [showToast]
  );

  const renameShelf = useCallback(
    (shelfId: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      setState((prev) => ({
        ...prev,
        myShelves: prev.myShelves.map((s) => (s.id === shelfId ? { ...s, name: trimmed } : s)),
        syncGroups: prev.syncGroups.map((g) => ({
          ...g,
          shelves: g.shelves.map((s) => (s.id === shelfId ? { ...s, name: trimmed } : s)),
        })),
      }));
      showToast(`Renamed shelf to "${trimmed}"`);
    },
    [showToast]
  );

  const updateLibraryItem: AppContextValue['updateLibraryItem'] = useCallback(
    (shelfId, itemId, patch, moveToShelfId) => {
      setState((prev) => {
        const updateInShelves = (shelves: Shelf[]): Shelf[] => {
          const sourceShelf = shelves.find((s) => s.id === shelfId);
          const item = sourceShelf?.items.find((i) => i.id === itemId);
          if (!sourceShelf || !item) return shelves;
          const updatedItem: LibraryItem = { ...item, ...patch };
          if (moveToShelfId && moveToShelfId !== shelfId && shelves.some((s) => s.id === moveToShelfId)) {
            return shelves.map((s) => {
              if (s.id === shelfId) {
                return { ...s, items: s.items.filter((i) => i.id !== itemId) };
              }
              if (s.id === moveToShelfId) {
                return { ...s, items: [...s.items, updatedItem] };
              }
              return s;
            });
          }
          return shelves.map((s) =>
            s.id === shelfId
              ? { ...s, items: s.items.map((i) => (i.id === itemId ? updatedItem : i)) }
              : s
          );
        };

        return {
          ...prev,
          myShelves: updateInShelves(prev.myShelves),
          syncGroups: prev.syncGroups.map((g) => ({ ...g, shelves: updateInShelves(g.shelves) })),
        };
      });
      showToast(moveToShelfId && moveToShelfId !== shelfId ? 'Item moved & updated' : 'Item updated');
    },
    [showToast]
  );

  const deleteLibraryItem = useCallback(
    (shelfId: string, itemId: string) => {
      setState((prev) => ({
        ...prev,
        myShelves: prev.myShelves.map((s) =>
          s.id === shelfId ? { ...s, items: s.items.filter((i) => i.id !== itemId) } : s
        ),
        syncGroups: prev.syncGroups.map((g) => ({
          ...g,
          shelves: g.shelves.map((s) =>
            s.id === shelfId ? { ...s, items: s.items.filter((i) => i.id !== itemId) } : s
          ),
        })),
      }));
      showToast('Removed from shelf', 'slate');
    },
    [showToast]
  );

  const saveItemToShelf: AppContextValue['saveItemToShelf'] = useCallback(
    (target, itemInput) => {
      const newItem: LibraryItem = {
        id: `item-${Date.now()}`,
        title: itemInput.title.trim() || 'Saved',
        fullTitle: itemInput.fullTitle ?? itemInput.title,
        mediaType: itemInput.mediaType,
        thumbnail: itemInput.thumbnail,
        spineColor: itemInput.spineColor,
        ribbonColor: itemInput.ribbonColor,
        authorUsername: itemInput.authorUsername,
        note: itemInput.note ?? '',
        duration: itemInput.duration,
        createdAt: 'Just now',
        visibility: 'public',
        sourcePostId: itemInput.sourcePostId,
      };

      if (target.kind === 'personal') {
        setState((prev) => ({
          ...prev,
          myShelves: prev.myShelves.map((s) =>
            s.id === target.shelfId ? { ...s, items: [...s.items, newItem] } : s
          ),
        }));
        showToast(`Saved "${newItem.title}" to My Library`);
      } else if (target.kind === 'sync') {
        setState((prev) => ({
          ...prev,
          syncGroups: prev.syncGroups.map((g) =>
            g.id === target.groupId
              ? {
                  ...g,
                  shelves: g.shelves.map((s) =>
                    s.id === target.shelfId ? { ...s, items: [...s.items, newItem] } : s
                  ),
                }
              : g
          ),
        }));
        showToast(`Added "${newItem.title}" to Synced Library`);
      } else {
        setState((prev) => ({
          ...prev,
          openLibraries: prev.openLibraries.map((lib) => {
            if (lib.id !== target.openLibraryId) return lib;
            if (lib.mode === 'approval_required' && lib.ownerId !== prev.currentUser.id) {
              return {
                ...lib,
                pendingItems: [
                  {
                    ...newItem,
                    status: 'pending',
                    submittedBy: `@${prev.currentUser.username}`,
                  },
                  ...lib.pendingItems,
                ],
              };
            }
            if (lib.mode === 'approval_required' && lib.ownerId === prev.currentUser.id) {
              return {
                ...lib,
                items: [{ ...newItem, status: 'approved' }, ...lib.items],
              };
            }
            return {
              ...lib,
              contributorsCount: lib.contributorsCount + 1,
              items: [{ ...newItem, status: 'approved' }, ...lib.items],
            };
          }),
        }));
        showToast(`Contributed "${newItem.title}" to Open Library`);
      }
    },
    [showToast]
  );

  // Sync Groups
  const createOrUpdateSyncGroup: AppContextValue['createOrUpdateSyncGroup'] = useCallback(
    ({ name, memberIds, duration, permission }) => {
      const id = `sync-${Date.now()}`;
      const uniqueMembers = Array.from(new Set(['me', ...memberIds]));
      const handleBase = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'sync';
      setState((prev) => ({
        ...prev,
        syncGroups: [
          {
            id,
            name: name.trim() || 'Shared Sync',
            handle: `@${handleBase}`,
            memberIds: uniqueMembers,
            duration,
            permission,
            paused: false,
            updatedAt: `${uniqueMembers.length} people • ${duration}`,
            shelves: [
              {
                id: `sync-shelf-${Date.now()}`,
                name: 'Shared Picks',
                plaqueSubtitle: permission,
                ownerId: 'me',
                isShared: true,
                items: prev.myShelves[0]?.items.slice(0, 2) ?? [],
              },
            ],
          },
          ...prev.syncGroups,
        ],
      }));
      showToast(`Synced with ${uniqueMembers.length - 1} friend${uniqueMembers.length > 2 ? 's' : ''}`);
      return id;
    },
    [showToast]
  );

  const setSyncGroupDuration = useCallback(
    (groupId: string, duration: SyncDuration) => {
      setState((prev) => ({
        ...prev,
        syncGroups: prev.syncGroups.map((g) =>
          g.id === groupId
            ? {
                ...g,
                duration,
                paused: false,
                updatedAt:
                  g.memberIds.length > 2
                    ? `${g.memberIds.length} people • ${duration}`
                    : `Synced • ${duration}`,
              }
            : g
        ),
      }));
      showToast(`Sync duration set to ${duration}`);
    },
    [showToast]
  );

  const togglePauseSyncGroup = useCallback(
    (groupId: string) => {
      setState((prev) => ({
        ...prev,
        syncGroups: prev.syncGroups.map((g) =>
          g.id === groupId ? { ...g, paused: !g.paused } : g
        ),
      }));
      showToast('Sync status updated', 'slate');
    },
    [showToast]
  );

  const removeMemberFromSyncGroup = useCallback(
    (groupId: string, memberId: string) => {
      if (memberId === 'me') return;
      setState((prev) => ({
        ...prev,
        syncGroups: prev.syncGroups.map((g) =>
          g.id === groupId
            ? {
                ...g,
                memberIds: g.memberIds.filter((id) => id !== memberId),
                updatedAt: `${g.memberIds.length - 1} people • ${g.duration}`,
              }
            : g
        ),
      }));
      showToast('Removed member from sync', 'slate');
    },
    [showToast]
  );

  const addMemberToSyncGroup = useCallback(
    (groupId: string, memberId: string) => {
      setState((prev) => ({
        ...prev,
        syncGroups: prev.syncGroups.map((g) =>
          g.id === groupId && !g.memberIds.includes(memberId)
            ? {
                ...g,
                memberIds: [...g.memberIds, memberId],
                updatedAt: `${g.memberIds.length + 1} people • ${g.duration}`,
              }
            : g
        ),
      }));
      showToast('Added friend to sync');
    },
    [showToast]
  );

  const unsyncGroup = useCallback(
    (groupId: string) => {
      setState((prev) => ({
        ...prev,
        syncGroups: prev.syncGroups.filter((g) => g.id !== groupId),
      }));
      showToast('Library unsynced', 'slate');
    },
    [showToast]
  );

  // Open Libraries
  const createOpenLibrary: AppContextValue['createOpenLibrary'] = useCallback(
    ({ name, topic, description, mode, coverImage }) => {
      const id = `open-${Date.now()}`;
      setState((prev) => ({
        ...prev,
        openLibraries: [
          {
            id,
            name: name.trim() || 'Open Library',
            topic: topic.trim() || 'Community',
            description: description.trim() || 'Public topic library curated by members.',
            ownerId: prev.currentUser.id,
            ownerUsername: prev.currentUser.username,
            mode,
            coverImage,
            contributorsCount: 1,
            items: [],
            pendingItems: [],
            createdAt: 'Just now',
          },
          ...prev.openLibraries,
        ],
      }));
      showToast(`Created Open Library "${name.trim()}"`);
      return id;
    },
    [showToast]
  );

  const approvePendingItem = useCallback(
    (openLibId: string, itemId: string) => {
      setState((prev) => ({
        ...prev,
        openLibraries: prev.openLibraries.map((lib) => {
          if (lib.id !== openLibId) return lib;
          const found = lib.pendingItems.find((i) => i.id === itemId);
          if (!found) return lib;
          return {
            ...lib,
            pendingItems: lib.pendingItems.filter((i) => i.id !== itemId),
            items: [{ ...found, status: 'approved' }, ...lib.items],
            contributorsCount: lib.contributorsCount + 1,
          };
        }),
      }));
      showToast('Approved and added to shelves');
    },
    [showToast]
  );

  const rejectPendingItem = useCallback(
    (openLibId: string, itemId: string) => {
      setState((prev) => ({
        ...prev,
        openLibraries: prev.openLibraries.map((lib) =>
          lib.id === openLibId
            ? { ...lib, pendingItems: lib.pendingItems.filter((i) => i.id !== itemId) }
            : lib
        ),
      }));
      showToast('Submission rejected', 'slate');
    },
    [showToast]
  );

  const removeOpenLibraryItem = useCallback(
    (openLibId: string, itemId: string) => {
      setState((prev) => ({
        ...prev,
        openLibraries: prev.openLibraries.map((lib) =>
          lib.id === openLibId
            ? { ...lib, items: lib.items.filter((i) => i.id !== itemId) }
            : lib
        ),
      }));
      showToast('Item removed from Open Library', 'slate');
    },
    [showToast]
  );

  const findShelfAndItem = useCallback(
    (shelfId: string, itemId: string) => {
      const allShelves = [
        ...state.myShelves,
        ...state.syncGroups.flatMap((g) => g.shelves),
      ];
      const shelf = allShelves.find((s) => s.id === shelfId);
      const item = shelf?.items.find((i) => i.id === itemId);
      if (!shelf || !item) return null;
      return { shelf, item };
    },
    [state.myShelves, state.syncGroups]
  );

  const getOpenLibraryById = useCallback(
    (id: string) => state.openLibraries.find((l) => l.id === id),
    [state.openLibraries]
  );

  return (
    <AppContext.Provider
      value={{
        state,
        activeTab,
        setActiveTab,
        activeChatId,
        setActiveChatId,
        libraryView,
        setLibraryView,
        libraryScope,
        setLibraryScope,
        focusedShelfId,
        setFocusedShelfId,
        focusedOpenLibId,
        setFocusedOpenLibId,
        toast,
        showToast,
        callSession,
        startCall,
        updateCall,
        endCall,
        toggleLike,
        addComment,
        takeCoScrollControl,
        toggleCoScrollVoice,
        setCoScrollIndex,
        sendQuickOverlayMessage,
        sendMessage,
        sendVoiceNote,
        shareCardToChat,
        openOrCreateDirectChat,
        toggleFriend,
        acceptRequest,
        createShelf,
        renameShelf,
        updateLibraryItem,
        deleteLibraryItem,
        saveItemToShelf,
        createOrUpdateSyncGroup,
        setSyncGroupDuration,
        togglePauseSyncGroup,
        removeMemberFromSyncGroup,
        addMemberToSyncGroup,
        unsyncGroup,
        createOpenLibrary,
        approvePendingItem,
        rejectPendingItem,
        removeOpenLibraryItem,
        findShelfAndItem,
        getOpenLibraryById,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
