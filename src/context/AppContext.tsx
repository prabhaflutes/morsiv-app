import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  deleteUser,
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../services/firebase';
import type {
  AppState,
  CallSession,
  ChatMessage,
  ChatThread,
  CoScrollState,
  DeepLinkTarget,
  FeedComment,
  FeedPost,
  FriendRequest,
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
  SyncGroup,
  SyncPermission,
  UserProfile,
  Visibility,
} from '../types';

export interface ToastNotice {
  id: string;
  message: string;
  tone?: 'teal' | 'gold' | 'slate';
}

const DEFAULT_COSCROLL: CoScrollState = {
  roomId: 'global',
  active: true,
  driverUid: null,
  driverName: 'Nobody yet',
  driverIsMe: false,
  voiceOn: true,
  muted: false,
  activeIndex: 0,
  participantIds: [],
  liveMessages: [],
};

interface AppContextValue {
  state: AppState;
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  needsOnboarding: boolean;
  completeOnboarding: (profile: UserProfile) => void;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;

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
  sharedPreview: { shelf?: Shelf; item?: LibraryItem } | null;
  clearSharedPreview: () => void;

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
    photoUrl?: string;
    mode: 'voice' | 'video';
    memberCount?: number;
  }) => void;
  updateCall: (patch: Partial<CallSession>) => void;
  endCall: () => void;

  // Feed & Co-Scroll
  createFeedPost: (opts: {
    caption: string;
    mediaType: MediaType;
    imageUrl: string;
    videoUrl?: string;
    visibility: Visibility;
    location?: string;
    suggestedBookTitle?: string;
  }) => Promise<void>;
  deleteFeedPost: (postId: string) => Promise<void>;
  toggleLike: (postId: string) => Promise<void>;
  addComment: (postId: string, text: string) => Promise<void>;
  takeCoScrollControl: () => Promise<void>;
  toggleCoScrollVoice: () => Promise<void>;
  setCoScrollIndex: (idx: number) => Promise<void>;
  sendQuickOverlayMessage: (text: string) => Promise<void>;

  // Chats & Friends
  sendMessage: (chatId: string, text: string) => Promise<void>;
  sendVoiceNote: (chatId: string, durationSec: number) => Promise<void>;
  shareCardToChat: (chatId: string, card: SharedLibraryCard) => Promise<void>;
  openOrCreateDirectChat: (userId: string) => Promise<void>;
  createGroupChat: (name: string, memberIds: string[]) => Promise<void>;
  sendFriendRequest: (toUser: UserProfile) => Promise<void>;
  acceptFriendRequest: (requestId: string) => Promise<void>;
  declineFriendRequest: (requestId: string) => Promise<void>;
  removeFriend: (userId: string) => Promise<void>;

  // Personal & Synced Library
  createShelf: (name: string, plaqueSubtitle?: string) => Promise<string>;
  renameShelf: (shelfId: string, newName: string) => Promise<void>;
  deleteShelf: (shelfId: string) => Promise<void>;
  updateLibraryItem: (
    shelfId: string,
    itemId: string,
    patch: Partial<Pick<LibraryItem, 'title' | 'spineColor' | 'ribbonColor' | 'note'>>,
    moveToShelfId?: string
  ) => Promise<void>;
  deleteLibraryItem: (shelfId: string, itemId: string) => Promise<void>;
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
      videoUrl?: string;
      spineColor: string;
      ribbonColor: string;
      authorUsername: string;
      note?: string;
      duration?: string;
      sourcePostId?: string;
    }
  ) => Promise<void>;

  // Sync Groups
  createOrUpdateSyncGroup: (opts: {
    name: string;
    memberIds: string[];
    duration: SyncDuration;
    permission: SyncPermission;
  }) => Promise<string>;
  setSyncGroupDuration: (groupId: string, duration: SyncDuration) => Promise<void>;
  togglePauseSyncGroup: (groupId: string) => Promise<void>;
  removeMemberFromSyncGroup: (groupId: string, memberId: string) => Promise<void>;
  addMemberToSyncGroup: (groupId: string, memberId: string) => Promise<void>;
  unsyncGroup: (groupId: string) => Promise<void>;

  // Open Libraries
  createOpenLibrary: (opts: {
    name: string;
    topic: string;
    description: string;
    mode: OpenLibraryMode;
    coverImage: string;
  }) => Promise<string>;
  approvePendingItem: (openLibId: string, itemId: string) => Promise<void>;
  rejectPendingItem: (openLibId: string, itemId: string) => Promise<void>;
  removeOpenLibraryItem: (openLibId: string, itemId: string) => Promise<void>;

  openSharedCard: (card: SharedLibraryCard) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function parseDeepLinkFromUrl(): DeepLinkTarget | null {
  try {
    const raw = new URLSearchParams(window.location.search).get('share');
    if (!raw) return null;
    const parts = raw.split(':');
    if (parts[0] === 'shelf' && parts[1]) {
      return { kind: 'shelf', id: parts[1] };
    }
    if (parts[0] === 'book' && parts[2]) {
      return { kind: 'book', shelfId: parts[1], id: parts[2] };
    }
    if (parts[0] === 'book' && parts[1]) {
      return { kind: 'book', id: parts[1] };
    }
  } catch {
    // Ignore malformed URLs
  }
  return null;
}

function pairId(a: string, b: string): string {
  return [a, b].sort().join('__');
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  const [rawUsers, setRawUsers] = useState<UserProfile[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [myShelves, setMyShelves] = useState<Shelf[]>([]);
  const [syncGroups, setSyncGroups] = useState<SyncGroup[]>([]);
  const [openLibraries, setOpenLibraries] = useState<OpenLibrary[]>([]);
  const [publicPosts, setPublicPosts] = useState<FeedPost[]>([]);
  const [myPosts, setMyPosts] = useState<FeedPost[]>([]);
  const [rawChats, setRawChats] = useState<ChatThread[]>([]);
  const [activeMessages, setActiveMessages] = useState<Record<string, ChatMessage[]>>({});
  const [coScrollDoc, setCoScrollDoc] = useState<CoScrollState>(DEFAULT_COSCROLL);

  const [activeTab, setActiveTab] = useState<NavTab>('chats');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [libraryView, setLibraryView] = useState<LibraryViewMode>('simple');
  const [libraryScope, setLibraryScope] = useState<LibraryScope>('mine');
  const [focusedShelfId, setFocusedShelfId] = useState<string | null>(null);
  const [focusedOpenLibId, setFocusedOpenLibId] = useState<string | null>(null);
  const [sharedPreview, setSharedPreview] = useState<{ shelf?: Shelf; item?: LibraryItem } | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [callSession, setCallSession] = useState<CallSession | null>(null);

  const pendingDeepLinkRef = useRef<DeepLinkTarget | null>(parseDeepLinkFromUrl());

  const showToast = useCallback((message: string, tone: ToastNotice['tone'] = 'teal') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 2800);
  }, []);

  // Auth listener
  useEffect(() => {
    if (!auth || !db) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setCurrentUser(null);
        setNeedsOnboarding(false);
        setRawUsers([]);
        setFriendRequests([]);
        setMyShelves([]);
        setSyncGroups([]);
        setOpenLibraries([]);
        setPublicPosts([]);
        setMyPosts([]);
        setRawChats([]);
        setActiveMessages({});
        setActiveChatId(null);
        setAuthReady(true);
        return;
      }
      try {
        const snap = await getDoc(doc(db!, 'users', fbUser.uid));
        if (snap.exists()) {
          setCurrentUser({ id: fbUser.uid, ...(snap.data() as Omit<UserProfile, 'id'>) });
          setNeedsOnboarding(false);
        } else {
          setCurrentUser(null);
          setNeedsOnboarding(true);
        }
      } catch (err) {
        showToast((err as Error).message || 'Could not load profile', 'slate');
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [showToast]);

  const completeOnboarding = useCallback(
    (profile: UserProfile) => {
      setCurrentUser(profile);
      setNeedsOnboarding(false);
      showToast(`Welcome to Morsiv, @${profile.username}!`);
    },
    [showToast]
  );

  const signOut = useCallback(async () => {
    if (!auth) return;
    if (Capacitor.isNativePlatform()) {
      await FirebaseAuthentication.signOut().catch(() => {});
    }
    await firebaseSignOut(auth);
    showToast('Signed out', 'slate');
  }, [showToast]);

  const deleteAccount = useCallback(async () => {
    if (!auth || !db || !auth.currentUser) return;
    const uid = auth.currentUser.uid;
    const handle = currentUser?.username;
    try {
      if (handle) {
        await deleteDoc(doc(db, 'usernames', handle)).catch(() => {});
      }
      await deleteDoc(doc(db, 'users', uid)).catch(() => {});
      await deleteUser(auth.currentUser);
      if (Capacitor.isNativePlatform()) {
        await FirebaseAuthentication.signOut().catch(() => {});
      }
      setCurrentUser(null);
      setNeedsOnboarding(false);
      showToast('Account deleted permanently', 'slate');
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/requires-recent-login') {
        showToast('Please sign out, sign back in, and try deleting again.', 'gold');
      } else {
        showToast((err as Error).message || 'Could not delete account', 'slate');
      }
      throw err;
    }
  }, [currentUser?.username, showToast]);

  // Real-time Firestore listeners (single-field queries ONLY — zero composite indexes)
  useEffect(() => {
    if (!db || !currentUser) return;
    const uid = currentUser.id;
    const unsubs: Array<() => void> = [];

    // 1. Public Users
    unsubs.push(
      onSnapshot(
        collection(db, 'users'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) }))
            .filter((u) => u.id !== uid);
          setRawUsers(list);
        },
        () => {}
      )
    );

    // 2. Friend Requests involving me
    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendRequests'), where('participants', 'array-contains', uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }))
            .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
          setFriendRequests(list);
        },
        () => {}
      )
    );

    // 3. My Personal Shelves
    unsubs.push(
      onSnapshot(
        query(collection(db, 'shelves'), where('ownerId', '==', uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Shelf, 'id'>) }))
            .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
          setMyShelves(list);
        },
        () => {}
      )
    );

    // 4. Multi-person Sync Groups containing me
    unsubs.push(
      onSnapshot(
        query(collection(db, 'syncGroups'), where('memberIds', 'array-contains', uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SyncGroup, 'id'>) }))
            .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
          setSyncGroups(list);
        },
        () => {}
      )
    );

    // 5. Open Libraries
    unsubs.push(
      onSnapshot(
        collection(db, 'openLibraries'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<OpenLibrary, 'id'>) }))
            .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
          setOpenLibraries(list);
        },
        () => {}
      )
    );

    // 6. Feed Posts (public + own private, merged client-side — zero composite index)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('visibility', '==', 'public')),
        (snap) => {
          setPublicPosts(
            snap.docs.map((d) => {
              const data = d.data() as Omit<FeedPost, 'id' | 'likedByMe'>;
              const likedBy = Array.isArray(data.likedBy) ? data.likedBy : [];
              return {
                ...data,
                id: d.id,
                likedBy,
                likes: likedBy.length,
                likedByMe: likedBy.includes(uid),
                comments: Array.isArray(data.comments) ? data.comments : [],
              };
            })
          );
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('authorId', '==', uid)),
        (snap) => {
          setMyPosts(
            snap.docs.map((d) => {
              const data = d.data() as Omit<FeedPost, 'id' | 'likedByMe'>;
              const likedBy = Array.isArray(data.likedBy) ? data.likedBy : [];
              return {
                ...data,
                id: d.id,
                likedBy,
                likes: likedBy.length,
                likedByMe: likedBy.includes(uid),
                comments: Array.isArray(data.comments) ? data.comments : [],
              };
            })
          );
        },
        () => {}
      )
    );

    // 7. Chats involving me
    unsubs.push(
      onSnapshot(
        query(collection(db, 'chats'), where('memberIds', 'array-contains', uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({
              id: d.id,
              messages: [],
              ...(d.data() as Omit<ChatThread, 'id' | 'messages'>),
            }))
            .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
          setRawChats(list);
        },
        () => {}
      )
    );

    // 8. Global Live Co-Scroll Room
    unsubs.push(
      onSnapshot(
        doc(db, 'coscrollRooms', 'global'),
        (snap) => {
          if (!snap.exists()) {
            setCoScrollDoc(DEFAULT_COSCROLL);
            return;
          }
          const data = snap.data() as Partial<CoScrollState>;
          const now = Date.now();
          const freshMessages = (data.liveMessages ?? []).filter(
            (m) => now - (m.createdAtMs ?? 0) < 9000
          );
          setCoScrollDoc({
            roomId: 'global',
            active: data.active ?? true,
            driverUid: data.driverUid ?? null,
            driverName: data.driverName ?? 'Nobody yet',
            driverIsMe: data.driverUid === uid,
            voiceOn: data.voiceOn ?? true,
            muted: !(data.voiceOn ?? true),
            activeIndex: data.activeIndex ?? 0,
            participantIds: data.participantIds ?? [],
            liveMessages: freshMessages,
          });
        },
        () => {}
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [currentUser]);

  // Real-time messages listener for the active open chat
  useEffect(() => {
    if (!db || !activeChatId || !currentUser) return;
    const unsub = onSnapshot(
      collection(db, 'chats', activeChatId, 'messages'),
      (snap) => {
        const msgs = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));
        setActiveMessages((prev) => ({ ...prev, [activeChatId]: msgs }));
      },
      () => {}
    );
    return () => unsub();
  }, [activeChatId, currentUser]);

  // Handle deep-link sharing (`/?share=shelf:...` or `/?share=book:...`) after sign-in
  useEffect(() => {
    const target = pendingDeepLinkRef.current;
    if (!target || !db || !currentUser) return;
    pendingDeepLinkRef.current = null;

    (async () => {
      try {
        if (target.kind === 'shelf') {
          const snap = await getDoc(doc(db!, 'shelves', target.id));
          if (snap.exists()) {
            const shelf = { id: snap.id, ...(snap.data() as Omit<Shelf, 'id'>) };
            setSharedPreview({ shelf });
            setLibraryScope('mine');
            setLibraryView('simple');
            setActiveTab('library');
            showToast(`Opened shared shelf "${shelf.name}"`);
          } else {
            showToast('Shared shelf not found or removed', 'slate');
          }
        } else if (target.kind === 'book' && target.shelfId) {
          const snap = await getDoc(doc(db!, 'shelves', target.shelfId));
          if (snap.exists()) {
            const shelf = { id: snap.id, ...(snap.data() as Omit<Shelf, 'id'>) };
            const item = shelf.items.find((i) => i.id === target.id);
            if (item) {
              setSharedPreview({ shelf, item });
              setActiveTab('library');
              showToast(`Opened shared book "${item.title}"`);
            }
          } else {
            showToast('Shared item not found', 'slate');
          }
        }
        // Clean URL query param gently
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        showToast('Could not open shared link', 'slate');
      }
    })();
  }, [currentUser, showToast]);

  // Derived friend relationships from real `friendRequests`
  const users: UserProfile[] = useMemo(() => {
    const uid = currentUser?.id;
    return rawUsers.map((u) => {
      const accepted = friendRequests.some(
        (r) =>
          r.status === 'accepted' &&
          ((r.fromUid === uid && r.toUid === u.id) || (r.fromUid === u.id && r.toUid === uid))
      );
      const outgoing = friendRequests.some(
        (r) => r.status === 'pending' && r.fromUid === uid && r.toUid === u.id
      );
      const incoming = friendRequests.some(
        (r) => r.status === 'pending' && r.fromUid === u.id && r.toUid === uid
      );
      return {
        ...u,
        isFriend: accepted,
        hasPendingOutgoing: outgoing,
        hasPendingIncoming: incoming,
      };
    });
  }, [rawUsers, friendRequests, currentUser?.id]);

  // Merge public & my posts cleanly
  const feedPosts: FeedPost[] = useMemo(() => {
    const map = new Map<string, FeedPost>();
    [...publicPosts, ...myPosts].forEach((p) => map.set(p.id, p));
    return Array.from(map.values()).sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  }, [publicPosts, myPosts]);

  // Hydrate chats with active messages and live display info for 1-on-1 chats
  const chats: ChatThread[] = useMemo(() => {
    const uid = currentUser?.id;
    return rawChats.map((c) => {
      let name = c.name;
      let handle = c.handle;
      let initial = c.initial;
      let avatarBg = c.avatarBg;
      let avatarInk = c.avatarInk;
      let photoUrl = c.photoUrl;
      let online = c.online;

      if (!c.isGroup && uid) {
        const peerId = c.memberIds.find((id) => id !== uid);
        const peer = rawUsers.find((u) => u.id === peerId);
        if (peer) {
          name = peer.name;
          handle = `@${peer.username}`;
          initial = peer.initial;
          avatarBg = peer.avatarBg;
          avatarInk = peer.avatarInk;
          photoUrl = peer.photoUrl;
          online = peer.online;
        }
      }
      return {
        ...c,
        name,
        handle,
        initial,
        avatarBg,
        avatarInk,
        photoUrl,
        online,
        messages: activeMessages[c.id] ?? [],
      };
    });
  }, [rawChats, rawUsers, activeMessages, currentUser?.id]);

  const state: AppState = useMemo(
    () => ({
      currentUser,
      users,
      friendRequests,
      myShelves,
      syncGroups,
      openLibraries,
      feedPosts,
      chats,
      coScroll: coScrollDoc,
    }),
    [currentUser, users, friendRequests, myShelves, syncGroups, openLibraries, feedPosts, chats, coScrollDoc]
  );

  // Calling overlay
  const startCall: AppContextValue['startCall'] = useCallback((opts) => {
    setCallSession({
      active: true,
      chatId: opts.chatId,
      participantName: opts.name,
      participantHandle: opts.handle,
      initial: opts.initial,
      avatarBg: opts.avatarBg,
      avatarInk: opts.avatarInk,
      photoUrl: opts.photoUrl,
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

  // Feed & Co-Scroll Actions
  const createFeedPost: AppContextValue['createFeedPost'] = useCallback(
    async ({ caption, mediaType, imageUrl, videoUrl, visibility, location, suggestedBookTitle }) => {
      if (!db || !currentUser) return;
      const now = Date.now();
      await addDoc(collection(db, 'posts'), {
        authorId: currentUser.id,
        authorName: currentUser.name,
        authorUsername: currentUser.username,
        authorInitial: currentUser.initial,
        avatarBg: currentUser.avatarBg,
        avatarInk: currentUser.avatarInk,
        ...(currentUser.photoUrl ? { authorPhotoUrl: currentUser.photoUrl } : {}),
        mediaType,
        imageUrl,
        ...(videoUrl ? { videoUrl } : {}),
        caption: caption.trim(),
        ...(location?.trim() ? { location: location.trim() } : {}),
        visibility,
        likes: 0,
        likedBy: [],
        comments: [],
        suggestedShelf: myShelves[0]?.id ?? '',
        suggestedBookTitle: (suggestedBookTitle?.trim() || caption.trim().slice(0, 14) || 'Saved'),
        createdAtMs: now,
      });
      showToast(visibility === 'private' ? 'Private post published' : 'Public post published!');
    },
    [currentUser, myShelves, showToast]
  );

  const deleteFeedPost = useCallback(
    async (postId: string) => {
      if (!db) return;
      await deleteDoc(doc(db, 'posts', postId));
      showToast('Post deleted', 'slate');
    },
    [showToast]
  );

  const toggleLike = useCallback(
    async (postId: string) => {
      if (!db || !currentUser) return;
      const target = feedPosts.find((p) => p.id === postId);
      if (!target) return;
      const ref = doc(db, 'posts', postId);
      await updateDoc(ref, {
        likedBy: target.likedByMe ? arrayRemove(currentUser.id) : arrayUnion(currentUser.id),
      });
    },
    [currentUser, feedPosts]
  );

  const addComment = useCallback(
    async (postId: string, text: string) => {
      if (!db || !currentUser || !text.trim()) return;
      const newComment: FeedComment = {
        id: `c-${Date.now()}`,
        authorUid: currentUser.id,
        authorUsername: currentUser.username,
        authorInitial: currentUser.initial,
        avatarBg: currentUser.avatarBg,
        avatarInk: currentUser.avatarInk,
        ...(currentUser.photoUrl ? { photoUrl: currentUser.photoUrl } : {}),
        text: text.trim(),
        timestamp: nowTimeLabel(),
      };
      await updateDoc(doc(db, 'posts', postId), {
        comments: arrayUnion(newComment),
      });
    },
    [currentUser]
  );

  const takeCoScrollControl = useCallback(async () => {
    if (!db || !currentUser) return;
    const relinquishing = coScrollDoc.driverUid === currentUser.id;
    await setDoc(
      doc(db, 'coscrollRooms', 'global'),
      {
        active: true,
        driverUid: relinquishing ? null : currentUser.id,
        driverName: relinquishing ? 'Open' : currentUser.name,
        participantIds: arrayUnion(currentUser.id),
        updatedAtMs: Date.now(),
      },
      { merge: true }
    );
    showToast(relinquishing ? 'Released Co-Scroll control' : 'You have Co-Scroll control');
  }, [currentUser, coScrollDoc.driverUid, showToast]);

  const toggleCoScrollVoice = useCallback(async () => {
    if (!db || !currentUser) return;
    await setDoc(
      doc(db, 'coscrollRooms', 'global'),
      {
        voiceOn: !coScrollDoc.voiceOn,
        participantIds: arrayUnion(currentUser.id),
        updatedAtMs: Date.now(),
      },
      { merge: true }
    );
  }, [currentUser, coScrollDoc.voiceOn]);

  const setCoScrollIndex = useCallback(
    async (idx: number) => {
      if (!db || !currentUser) return;
      // Only write live scroll index if user is driver or no one holds control
      setCoScrollDoc((prev) => ({ ...prev, activeIndex: idx }));
      if (!coScrollDoc.driverUid || coScrollDoc.driverUid === currentUser.id) {
        await setDoc(
          doc(db, 'coscrollRooms', 'global'),
          {
            activeIndex: idx,
            driverUid: currentUser.id,
            driverName: currentUser.name,
            participantIds: arrayUnion(currentUser.id),
            updatedAtMs: Date.now(),
          },
          { merge: true }
        );
      }
    },
    [currentUser, coScrollDoc.driverUid]
  );

  const sendQuickOverlayMessage = useCallback(
    async (text: string) => {
      if (!db || !currentUser || !text.trim()) return;
      const msg = {
        id: `lm-${Date.now()}`,
        sender: currentUser.name,
        senderUid: currentUser.id,
        text: text.trim(),
        color: '#0EA5A4',
        createdAtMs: Date.now(),
      };
      const next = [...coScrollDoc.liveMessages.slice(-3), msg];
      await setDoc(
        doc(db, 'coscrollRooms', 'global'),
        {
          liveMessages: next,
          participantIds: arrayUnion(currentUser.id),
          updatedAtMs: Date.now(),
        },
        { merge: true }
      );
    },
    [currentUser, coScrollDoc.liveMessages]
  );

  // Friends & Requests
  const sendFriendRequest = useCallback(
    async (toUser: UserProfile) => {
      if (!db || !currentUser) return;
      const id = pairId(currentUser.id, toUser.id);
      await setDoc(doc(db, 'friendRequests', id), {
        fromUid: currentUser.id,
        toUid: toUser.id,
        participants: [currentUser.id, toUser.id],
        status: 'pending',
        fromName: currentUser.name,
        fromUsername: currentUser.username,
        fromNumericId: currentUser.numericId,
        fromInitial: currentUser.initial,
        fromAvatarBg: currentUser.avatarBg,
        fromAvatarInk: currentUser.avatarInk,
        ...(currentUser.photoUrl ? { fromPhotoUrl: currentUser.photoUrl } : {}),
        createdAt: Date.now(),
      });
      showToast(`Friend request sent to @${toUser.username}`);
    },
    [currentUser, showToast]
  );

  const acceptFriendRequest = useCallback(
    async (requestId: string) => {
      if (!db) return;
      await updateDoc(doc(db, 'friendRequests', requestId), { status: 'accepted' });
      showToast('Friend request accepted!');
    },
    [showToast]
  );

  const declineFriendRequest = useCallback(
    async (requestId: string) => {
      if (!db) return;
      await deleteDoc(doc(db, 'friendRequests', requestId));
      showToast('Request declined', 'slate');
    },
    [showToast]
  );

  const removeFriend = useCallback(
    async (userId: string) => {
      if (!db || !currentUser) return;
      await deleteDoc(doc(db, 'friendRequests', pairId(currentUser.id, userId)));
      showToast('Friend removed', 'slate');
    },
    [currentUser, showToast]
  );

  // Chats
  const openOrCreateDirectChat = useCallback(
    async (userId: string) => {
      if (!db || !currentUser) return;
      const chatId = `dm_${pairId(currentUser.id, userId)}`;
      const existing = rawChats.find((c) => c.id === chatId);
      if (!existing) {
        const peer = rawUsers.find((u) => u.id === userId);
        await setDoc(doc(db, 'chats', chatId), {
          isGroup: false,
          name: peer?.name ?? 'Friend',
          handle: peer ? `@${peer.username}` : '',
          initial: peer?.initial ?? 'F',
          avatarBg: peer?.avatarBg ?? '#E6F6F6',
          avatarInk: peer?.avatarInk ?? '#0B6362',
          memberIds: [currentUser.id, userId],
          online: peer?.online ?? false,
          folder: 'Friends',
          previewText: 'Start a conversation',
          previewType: 'text',
          updatedAtMs: Date.now(),
        });
      }
      setActiveTab('chats');
      setActiveChatId(chatId);
    },
    [currentUser, rawChats, rawUsers]
  );

  const createGroupChat = useCallback(
    async (name: string, memberIds: string[]) => {
      if (!db || !currentUser || memberIds.length === 0) return;
      const allMembers = Array.from(new Set([currentUser.id, ...memberIds]));
      const handleBase = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'group';
      const ref = await addDoc(collection(db, 'chats'), {
        isGroup: true,
        name: name.trim() || 'Group Chat',
        handle: `@${handleBase}`,
        initial: name.trim().charAt(0).toUpperCase() || 'G',
        avatarBg: '#DCE8FF',
        avatarInk: '#1E3A5F',
        memberIds: allMembers,
        online: true,
        folder: 'Groups',
        previewText: `Group created • ${allMembers.length} members`,
        previewType: 'text',
        updatedAtMs: Date.now(),
      });
      setActiveTab('chats');
      setActiveChatId(ref.id);
      showToast(`Created group "${name.trim()}"`);
    },
    [currentUser, showToast]
  );

  const sendMessage = useCallback(
    async (chatId: string, text: string) => {
      if (!db || !currentUser || !text.trim()) return;
      const clean = text.trim();
      const now = Date.now();
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        senderId: currentUser.id,
        senderName: currentUser.name,
        text: clean,
        timestamp: nowTimeLabel(),
        createdAtMs: now,
        status: 'read',
      });
      await updateDoc(doc(db, 'chats', chatId), {
        previewText: clean,
        previewType: 'text',
        isRead: true,
        updatedAtMs: now,
      });
    },
    [currentUser]
  );

  const sendVoiceNote = useCallback(
    async (chatId: string, durationSec: number) => {
      if (!db || !currentUser) return;
      const now = Date.now();
      const dur = Math.max(1, durationSec);
      const waveform = Array.from({ length: 16 }, () => 22 + Math.floor(Math.random() * 68));
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        senderId: currentUser.id,
        senderName: currentUser.name,
        voiceNote: { durationSec: dur, waveform },
        timestamp: nowTimeLabel(),
        createdAtMs: now,
        status: 'read',
      });
      await updateDoc(doc(db, 'chats', chatId), {
        previewText: `Voice note • 0:${String(dur).padStart(2, '0')}`,
        previewType: 'text',
        isRead: true,
        updatedAtMs: now,
      });
    },
    [currentUser]
  );

  const shareCardToChat = useCallback(
    async (chatId: string, card: SharedLibraryCard) => {
      if (!db || !currentUser) return;
      const now = Date.now();
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        senderId: currentUser.id,
        senderName: currentUser.name,
        sharedCard: card,
        timestamp: nowTimeLabel(),
        createdAtMs: now,
        status: 'read',
      });
      await updateDoc(doc(db, 'chats', chatId), {
        previewText:
          card.kind === 'shelf' ? `Shared shelf: ${card.title}` : `Shared: ${card.title}`,
        previewType: 'shared_shelf',
        isRead: true,
        updatedAtMs: now,
      });
      showToast(`Sent "${card.title}" to chat`);
    },
    [currentUser, showToast]
  );

  // Personal & Synced Library
  const createShelf = useCallback(
    async (name: string, plaqueSubtitle?: string) => {
      if (!db || !currentUser) return '';
      const now = Date.now();
      const ref = await addDoc(collection(db, 'shelves'), {
        name: name.trim() || 'New Shelf',
        plaqueSubtitle: plaqueSubtitle?.trim() || 'Personal Shelf',
        ownerId: currentUser.id,
        items: [],
        createdAt: now,
        updatedAt: now,
      });
      showToast(`Created shelf "${name.trim()}"`);
      return ref.id;
    },
    [currentUser, showToast]
  );

  const renameShelf = useCallback(
    async (shelfId: string, newName: string) => {
      if (!db || !newName.trim()) return;
      const clean = newName.trim();
      const isMine = myShelves.some((s) => s.id === shelfId);
      if (isMine) {
        await updateDoc(doc(db, 'shelves', shelfId), { name: clean, updatedAt: Date.now() });
      } else {
        const group = syncGroups.find((g) => g.shelves.some((s) => s.id === shelfId));
        if (group) {
          const nextShelves = group.shelves.map((s) =>
            s.id === shelfId ? { ...s, name: clean } : s
          );
          await updateDoc(doc(db, 'syncGroups', group.id), {
            shelves: nextShelves,
            updatedAtMs: Date.now(),
          });
        }
      }
      showToast(`Renamed shelf to "${clean}"`);
    },
    [myShelves, syncGroups, showToast]
  );

  const deleteShelf = useCallback(
    async (shelfId: string) => {
      if (!db) return;
      await deleteDoc(doc(db, 'shelves', shelfId));
      showToast('Shelf deleted', 'slate');
    },
    [showToast]
  );

  const updateLibraryItem: AppContextValue['updateLibraryItem'] = useCallback(
    async (shelfId, itemId, patch, moveToShelfId) => {
      if (!db) return;
      const sourcePersonal = myShelves.find((s) => s.id === shelfId);
      if (sourcePersonal) {
        const item = sourcePersonal.items.find((i) => i.id === itemId);
        if (!item) return;
        const updatedItem: LibraryItem = { ...item, ...patch };
        if (moveToShelfId && moveToShelfId !== shelfId) {
          const dest = myShelves.find((s) => s.id === moveToShelfId);
          if (!dest) return;
          await updateDoc(doc(db, 'shelves', shelfId), {
            items: sourcePersonal.items.filter((i) => i.id !== itemId),
            updatedAt: Date.now(),
          });
          await updateDoc(doc(db, 'shelves', moveToShelfId), {
            items: [...dest.items, updatedItem],
            updatedAt: Date.now(),
          });
          showToast('Item moved & updated');
        } else {
          await updateDoc(doc(db, 'shelves', shelfId), {
            items: sourcePersonal.items.map((i) => (i.id === itemId ? updatedItem : i)),
            updatedAt: Date.now(),
          });
          showToast('Item updated');
        }
        return;
      }

      const group = syncGroups.find((g) => g.shelves.some((s) => s.id === shelfId));
      if (!group) return;
      const nextShelves = group.shelves.map((s) => {
        if (s.id !== shelfId) return s;
        return {
          ...s,
          items: s.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)),
        };
      });
      await updateDoc(doc(db, 'syncGroups', group.id), {
        shelves: nextShelves,
        updatedAtMs: Date.now(),
      });
      showToast('Synced item updated');
    },
    [myShelves, syncGroups, showToast]
  );

  const deleteLibraryItem = useCallback(
    async (shelfId: string, itemId: string) => {
      if (!db) return;
      const personal = myShelves.find((s) => s.id === shelfId);
      if (personal) {
        await updateDoc(doc(db, 'shelves', shelfId), {
          items: personal.items.filter((i) => i.id !== itemId),
          updatedAt: Date.now(),
        });
        showToast('Removed from shelf', 'slate');
        return;
      }
      const group = syncGroups.find((g) => g.shelves.some((s) => s.id === shelfId));
      if (group) {
        await updateDoc(doc(db, 'syncGroups', group.id), {
          shelves: group.shelves.map((s) =>
            s.id === shelfId ? { ...s, items: s.items.filter((i) => i.id !== itemId) } : s
          ),
          updatedAtMs: Date.now(),
        });
        showToast('Removed from synced shelf', 'slate');
      }
    },
    [myShelves, syncGroups, showToast]
  );

  const saveItemToShelf: AppContextValue['saveItemToShelf'] = useCallback(
    async (target, itemInput) => {
      if (!db || !currentUser) return;
      const newItem: LibraryItem = {
        id: `item-${Date.now()}`,
        title: itemInput.title.trim() || 'Saved',
        fullTitle: itemInput.fullTitle ?? itemInput.title,
        mediaType: itemInput.mediaType,
        thumbnail: itemInput.thumbnail,
        ...(itemInput.videoUrl ? { videoUrl: itemInput.videoUrl } : {}),
        spineColor: itemInput.spineColor,
        ribbonColor: itemInput.ribbonColor,
        authorUsername: itemInput.authorUsername,
        authorUid: currentUser.id,
        note: itemInput.note ?? '',
        ...(itemInput.duration ? { duration: itemInput.duration } : {}),
        createdAt: 'Just now',
        visibility: 'public',
        ...(itemInput.sourcePostId ? { sourcePostId: itemInput.sourcePostId } : {}),
      };

      if (target.kind === 'personal') {
        const shelf = myShelves.find((s) => s.id === target.shelfId);
        if (!shelf) return;
        await updateDoc(doc(db, 'shelves', target.shelfId), {
          items: [...shelf.items, newItem],
          updatedAt: Date.now(),
        });
        showToast(`Saved "${newItem.title}" to ${shelf.name}`);
      } else if (target.kind === 'sync') {
        const group = syncGroups.find((g) => g.id === target.groupId);
        if (!group) return;
        await updateDoc(doc(db, 'syncGroups', group.id), {
          shelves: group.shelves.map((s) =>
            s.id === target.shelfId ? { ...s, items: [...s.items, newItem] } : s
          ),
          updatedAtMs: Date.now(),
        });
        showToast(`Added "${newItem.title}" to ${group.name}`);
      } else {
        const lib = openLibraries.find((l) => l.id === target.openLibraryId);
        if (!lib) return;
        const needsApproval = lib.mode === 'approval_required' && lib.ownerId !== currentUser.id;
        if (needsApproval) {
          await updateDoc(doc(db, 'openLibraries', lib.id), {
            pendingItems: [
              {
                ...newItem,
                status: 'pending',
                submittedBy: `@${currentUser.username}`,
                submittedByUid: currentUser.id,
              },
              ...lib.pendingItems,
            ],
          });
          showToast(`Submitted "${newItem.title}" for owner approval`);
        } else {
          await updateDoc(doc(db, 'openLibraries', lib.id), {
            items: [{ ...newItem, status: 'approved' }, ...lib.items],
            contributorsCount: lib.contributorsCount + 1,
          });
          showToast(`Added "${newItem.title}" to ${lib.name}`);
        }
      }
    },
    [currentUser, myShelves, syncGroups, openLibraries, showToast]
  );

  // Sync Groups
  const createOrUpdateSyncGroup: AppContextValue['createOrUpdateSyncGroup'] = useCallback(
    async ({ name, memberIds, duration, permission }) => {
      if (!db || !currentUser) return '';
      const uniqueMembers = Array.from(new Set([currentUser.id, ...memberIds]));
      const handleBase = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'sync';
      const now = Date.now();
      const ref = await addDoc(collection(db, 'syncGroups'), {
        name: name.trim() || 'Shared Sync',
        handle: `@${handleBase}`,
        ownerId: currentUser.id,
        memberIds: uniqueMembers,
        duration,
        permission,
        paused: false,
        updatedAt: `${uniqueMembers.length} people • ${duration}`,
        updatedAtMs: now,
        shelves: [
          {
            id: `sync-shelf-${now}`,
            name: 'Shared Picks',
            plaqueSubtitle: permission,
            ownerId: currentUser.id,
            isShared: true,
            items: [],
          },
        ],
      });
      showToast(`Synced with ${uniqueMembers.length - 1} friend${uniqueMembers.length > 2 ? 's' : ''}`);
      return ref.id;
    },
    [currentUser, showToast]
  );

  const setSyncGroupDuration = useCallback(
    async (groupId: string, duration: SyncDuration) => {
      if (!db) return;
      const group = syncGroups.find((g) => g.id === groupId);
      if (!group) return;
      await updateDoc(doc(db, 'syncGroups', groupId), {
        duration,
        paused: false,
        updatedAt: `${group.memberIds.length} people • ${duration}`,
        updatedAtMs: Date.now(),
      });
      showToast(`Sync duration set to ${duration}`);
    },
    [syncGroups, showToast]
  );

  const togglePauseSyncGroup = useCallback(
    async (groupId: string) => {
      if (!db) return;
      const group = syncGroups.find((g) => g.id === groupId);
      if (!group) return;
      await updateDoc(doc(db, 'syncGroups', groupId), {
        paused: !group.paused,
        updatedAtMs: Date.now(),
      });
      showToast(group.paused ? 'Sync resumed' : 'Sync paused', 'slate');
    },
    [syncGroups, showToast]
  );

  const removeMemberFromSyncGroup = useCallback(
    async (groupId: string, memberId: string) => {
      if (!db || !currentUser || memberId === currentUser.id) return;
      const group = syncGroups.find((g) => g.id === groupId);
      if (!group) return;
      const nextMembers = group.memberIds.filter((id) => id !== memberId);
      await updateDoc(doc(db, 'syncGroups', groupId), {
        memberIds: nextMembers,
        updatedAt: `${nextMembers.length} people • ${group.duration}`,
        updatedAtMs: Date.now(),
      });
      showToast('Removed member from sync', 'slate');
    },
    [currentUser, syncGroups, showToast]
  );

  const addMemberToSyncGroup = useCallback(
    async (groupId: string, memberId: string) => {
      if (!db) return;
      const group = syncGroups.find((g) => g.id === groupId);
      if (!group || group.memberIds.includes(memberId)) return;
      const nextMembers = [...group.memberIds, memberId];
      await updateDoc(doc(db, 'syncGroups', groupId), {
        memberIds: nextMembers,
        updatedAt: `${nextMembers.length} people • ${group.duration}`,
        updatedAtMs: Date.now(),
      });
      showToast('Added friend to sync');
    },
    [syncGroups, showToast]
  );

  const unsyncGroup = useCallback(
    async (groupId: string) => {
      if (!db) return;
      await deleteDoc(doc(db, 'syncGroups', groupId));
      showToast('Library unsynced', 'slate');
    },
    [showToast]
  );

  // Open Libraries
  const createOpenLibrary: AppContextValue['createOpenLibrary'] = useCallback(
    async ({ name, topic, description, mode, coverImage }) => {
      if (!db || !currentUser) return '';
      const now = Date.now();
      const ref = await addDoc(collection(db, 'openLibraries'), {
        name: name.trim() || 'Open Library',
        topic: topic.trim() || 'Community',
        description: description.trim() || 'Public topic library curated by members.',
        ownerId: currentUser.id,
        ownerUsername: currentUser.username,
        mode,
        coverImage,
        contributorsCount: 1,
        items: [],
        pendingItems: [],
        createdAt: 'Just now',
        createdAtMs: now,
      });
      showToast(`Created Open Library "${name.trim()}"`);
      return ref.id;
    },
    [currentUser, showToast]
  );

  const approvePendingItem = useCallback(
    async (openLibId: string, itemId: string) => {
      if (!db) return;
      const lib = openLibraries.find((l) => l.id === openLibId);
      const found = lib?.pendingItems.find((i) => i.id === itemId);
      if (!lib || !found) return;
      await updateDoc(doc(db, 'openLibraries', openLibId), {
        pendingItems: lib.pendingItems.filter((i) => i.id !== itemId),
        items: [{ ...found, status: 'approved' }, ...lib.items],
        contributorsCount: lib.contributorsCount + 1,
      });
      showToast('Approved and published!');
    },
    [openLibraries, showToast]
  );

  const rejectPendingItem = useCallback(
    async (openLibId: string, itemId: string) => {
      if (!db) return;
      const lib = openLibraries.find((l) => l.id === openLibId);
      if (!lib) return;
      await updateDoc(doc(db, 'openLibraries', openLibId), {
        pendingItems: lib.pendingItems.filter((i) => i.id !== itemId),
      });
      showToast('Submission rejected', 'slate');
    },
    [openLibraries, showToast]
  );

  const removeOpenLibraryItem = useCallback(
    async (openLibId: string, itemId: string) => {
      if (!db) return;
      const lib = openLibraries.find((l) => l.id === openLibId);
      if (!lib) return;
      await updateDoc(doc(db, 'openLibraries', openLibId), {
        items: lib.items.filter((i) => i.id !== itemId),
      });
      showToast('Item removed from Open Library', 'slate');
    },
    [openLibraries, showToast]
  );

  // Open a shared Library card from Chat
  const openSharedCard = useCallback(
    async (card: SharedLibraryCard) => {
      if (!db) return;
      try {
        if (card.kind === 'shelf') {
          const snap = await getDoc(doc(db, 'shelves', card.id));
          if (snap.exists()) {
            setSharedPreview({ shelf: { id: snap.id, ...(snap.data() as Omit<Shelf, 'id'>) } });
          } else {
            setFocusedShelfId(card.shelfId ?? card.id);
          }
        } else if (card.shelfId) {
          const snap = await getDoc(doc(db, 'shelves', card.shelfId));
          if (snap.exists()) {
            const shelf = { id: snap.id, ...(snap.data() as Omit<Shelf, 'id'>) };
            const item = shelf.items.find((i) => i.id === card.id);
            if (item) {
              setSharedPreview({ shelf, item });
            } else {
              setSharedPreview({ shelf });
            }
          }
        }
        setActiveChatId(null);
        setActiveTab('library');
      } catch {
        setActiveChatId(null);
        setActiveTab('library');
      }
    },
    [showToast]
  );

  const clearSharedPreview = useCallback(() => setSharedPreview(null), []);

  return (
    <AppContext.Provider
      value={{
        state,
        authReady,
        firebaseUser,
        needsOnboarding,
        completeOnboarding,
        signOut,
        deleteAccount,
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
        sharedPreview,
        clearSharedPreview,
        toast,
        showToast,
        callSession,
        startCall,
        updateCall,
        endCall,
        createFeedPost,
        deleteFeedPost,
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
        createGroupChat,
        sendFriendRequest,
        acceptFriendRequest,
        declineFriendRequest,
        removeFriend,
        createShelf,
        renameShelf,
        deleteShelf,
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
        openSharedCard,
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
