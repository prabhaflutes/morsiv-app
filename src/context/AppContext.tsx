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
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../services/firebase';
import {
  clearSwrCacheForUid,
  getLastSignedInUid,
  readCachedMessagesIdb,
  readCachedMessagesSync,
  readSwrCache,
  removeCachedMessage,
  writeCachedMessages,
  writeSwrCache,
} from '../services/localCache';
import {
  decryptChatPayload,
  encryptChatPayload,
  ensureE2eeIdentity,
  getLocalE2eeIdentity,
  getLocalE2eeIdentitySync,
  idbDeleteIdentity,
  restoreE2eeFromPinBackup,
} from '../services/e2eeService';
import {
  ActiveCallController,
  acknowledgeCallRinging,
  buildIceServers,
  declineIncomingCall,
  markCallBusy,
  startHoldChime,
  startWebAudioRingback,
  startWebAudioRingtone,
} from '../services/callService';
import {
  startCallAudio,
  stopCallAudio,
  setCallAudioRoute,
  setKeepScreenOn,
  enterAndroidPipMode,
  startNativeRingback,
  stopNativeRingback,
  startNativeRingtone,
  stopNativeRingtone,
  type AudioRoutesState,
} from '../services/callAudioService';
import {
  registerPushTokens,
  unregisterPushToken,
  sendPushNotification,
} from '../services/pushService';
import { startPresenceManager } from '../services/presenceService';
import {
  clearChatNotification,
  initLocalNotifications,
  notifyIncomingCall,
  notifyNewMessage,
  notifySocial,
} from '../services/notificationService';
import {
  addItemToRoomShelf,
  addShelfToRoom,
  createLibraryRoomDoc,
  deleteLibraryRoomDoc,
  roomsCollection,
  updateLibraryRoomDoc,
} from '../services/libraryService';
import {
  DEFAULT_USER_SETTINGS,
  type AppState,
  type AppViewOverlay,
  type AspectMode,
  type AudioRoute,
  type CallDoc,
  type CallSession,
  type CallStats,
  type CallType,
  type ChatFileAttachment,
  type ChatMessage,
  type ChatThread,
  type ChatVoiceNote,
  type CoScrollState,
  type DeepLinkTarget,
  type EncryptedPayload,
  type FeedComment,
  type FeedPost,
  type FriendRequest,
  type LibraryItem,
  type LibraryRoom,
  type LibraryScope,
  type LibraryViewMode,
  type MediaType,
  type NavTab,
  type OpenLibrary,
  type OpenLibraryMode,
  type RoomTheme,
  type SharedLibraryCard,
  type Shelf,
  type ShelfWall,
  type Story,
  type SyncDuration,
  type SyncGroup,
  type SyncPermission,
  type TaggedUser,
  type UserE2eePublic,
  type UserProfile,
  type UserSettings,
  type Visibility,
  type WoodStyle,
} from '../types';
import { formatFirebaseError } from '../utils/firebaseErrors';
import { hapticLight, hapticSuccess } from '../utils/haptics';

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
  postId: null,
  participantIds: [],
  liveMessages: [],
};

function mergeSettings(raw?: Partial<UserSettings> | null): UserSettings {
  return {
    privacy: { ...DEFAULT_USER_SETTINGS.privacy, ...(raw?.privacy ?? {}) },
    library: { ...DEFAULT_USER_SETTINGS.library, ...(raw?.library ?? {}) },
    notifications: { ...DEFAULT_USER_SETTINGS.notifications, ...(raw?.notifications ?? {}) },
    appearance: { ...DEFAULT_USER_SETTINGS.appearance, ...(raw?.appearance ?? {}) },
  };
}

function isPasswordProviderUnverified(fbUser: FirebaseUser | null): boolean {
  if (!fbUser) return false;
  const usesPassword = fbUser.providerData.some((p) => p.providerId === 'password');
  const usesGoogle = fbUser.providerData.some((p) => p.providerId === 'google.com');
  return usesPassword && !usesGoogle && !fbUser.emailVerified;
}

function deterministicPairId(a: string, b: string): string {
  return [a, b].sort().join('_');
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function extractHashtags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]+/g);
  return matches ? Array.from(new Set(matches.map((m) => m.toLowerCase()))) : [];
}

function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9_.]+)/g);
  return matches ? Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))) : [];
}

function parseDeepLinkFromUrl(): DeepLinkTarget | null {
  try {
    const raw = new URLSearchParams(window.location.search).get('share');
    if (!raw) return null;
    const parts = raw.split(':');
    if (parts[0] === 'shelf' && parts[1]) {
      return { kind: 'shelf', id: parts[1] };
    }
    if (parts[0] === 'room' && parts[2]) {
      return { kind: 'room', ownerUid: parts[1], id: parts[2] };
    }
    if (parts[0] === 'book' && parts[2]) {
      return { kind: 'book', shelfId: parts[1], id: parts[2] };
    }
    if (parts[0] === 'book' && parts[1]) {
      return { kind: 'book', id: parts[1] };
    }
    if (parts[0] === 'user' && parts[1]) {
      return { kind: 'user', id: parts[1] };
    }
  } catch {
    // Ignore malformed URLs
  }
  return null;
}

interface E2eeLocalInfo {
  uid: string;
  privateKeyJwk: JsonWebKey;
  publicKeyJwk: JsonWebKey;
  keyFingerprint: string;
  keyVersion: number;
  updatedAt: number;
}

interface AppContextValue {
  state: AppState;
  authReady: boolean;
  isSyncing: boolean;
  dataHydrated: boolean;
  hasCachedSession: boolean;
  firebaseUser: FirebaseUser | null;
  needsEmailVerification: boolean;
  needsOnboarding: boolean;
  settings: UserSettings;
  refreshAuthVerification: () => Promise<void>;
  completeOnboarding: (profile: UserProfile) => void;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  triggerRefresh: () => void;

  // Navigation & Overlays
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  overlayView: AppViewOverlay;
  setOverlayView: (v: AppViewOverlay) => void;
  viewedUserId: string | null;
  openUserProfile: (uid: string) => void;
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
  sharedPreview: { shelf?: Shelf; item?: LibraryItem; room?: LibraryRoom } | null;
  clearSharedPreview: () => void;
  qrScannerOpen: boolean;
  setQrScannerOpen: (open: boolean) => void;
  storyViewerOpen: boolean;
  setStoryViewerOpen: (open: boolean) => void;
  createStory: (opts: {
    type: 'image' | 'video' | 'text';
    mediaUrl?: string;
    aspectRatio?: number;
    aspectMode?: AspectMode;
    text?: string;
    textOverlay?: string;
    bgStyle?: string;
    caption?: string;
    visibility: Visibility;
    allowedUids?: string[];
  }) => Promise<void>;
  deleteStory: (storyId: string) => Promise<void>;
  markStoryViewed: (storyId: string) => Promise<void>;
  replyToStory: (story: Story, text: string) => Promise<void>;

  // E2EE
  e2eeIdentity: E2eeLocalInfo | null;
  e2eeBackupModalOpen: boolean;
  e2eeBackupMode: 'setup' | 'restore';
  openE2eeBackupModal: (mode: 'setup' | 'restore') => void;
  closeE2eeBackupModal: () => void;
  restoreE2eeWithPin: (pin: string) => Promise<void>;
  resetE2eeKeypair: () => Promise<void>;

  // Toast
  toast: ToastNotice | null;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;

  // WebRTC Calling
  incomingCall: CallDoc | null;
  callSession: CallSession | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  callStats: CallStats | null;
  audioRoutes: AudioRoutesState;
  callMinimized: boolean;
  setCallMinimized: (min: boolean) => void;
  lastCallReaction: { id: string; emoji: string } | null;
  startCall: (peer: UserProfile, type: CallType, chatId?: string) => Promise<void>;
  acceptCall: () => Promise<void>;
  declineCall: () => Promise<void>;
  endCall: () => Promise<void>;
  toggleCallMute: () => void;
  toggleCallCamera: () => void;
  flipCallCamera: () => Promise<void>;
  toggleHold: () => Promise<void>;
  setAudioRoute: (route: AudioRoute) => Promise<void>;
  toggleMirrorFront: () => void;
  switchCallType: (nextType: CallType) => Promise<void>;
  sendCallReaction: (emoji: string) => void;
  enterPip: () => Promise<void>;
  sendMessageToCallPeer: () => void;
  callAgain: () => void;

  // Profile & Settings
  updateSettings: (next: UserSettings) => Promise<void>;
  updateProfileDetails: (opts: {
    name: string;
    username: string;
    bio: string;
    city: string;
    dob: string;
    photoUrl?: string;
    removePhoto?: boolean;
  }) => Promise<void>;
  blockUser: (uid: string) => Promise<void>;
  unblockUser: (uid: string) => Promise<void>;
  clearLocalCache: () => void;

  // Feed & Co-Scroll
  createFeedPost: (opts: {
    caption: string;
    mediaType: MediaType;
    imageUrl: string;
    videoUrl?: string;
    isTextOnly?: boolean;
    aspectRatio?: number;
    aspectMode?: AspectMode;
    visibility: Visibility;
    allowedUids?: string[];
    taggedUsers?: TaggedUser[];
    location?: string;
    suggestedBookTitle?: string;
  }) => Promise<void>;
  updateFeedPost: (
    postId: string,
    patch: {
      caption: string;
      visibility: Visibility;
      allowedUids?: string[];
      taggedUsers?: TaggedUser[];
    }
  ) => Promise<void>;
  updatePostAudience: (postId: string, visibility: Visibility, allowedUids?: string[]) => Promise<void>;
  deleteFeedPost: (postId: string) => Promise<void>;
  toggleLike: (postId: string) => Promise<void>;
  addComment: (postId: string, text: string) => Promise<void>;
  startPostSyncSession: (opts: {
    post: FeedPost;
    targetUserIds: string[];
    duration: SyncDuration;
  }) => Promise<void>;
  takeCoScrollControl: () => Promise<void>;
  toggleCoScrollVoice: () => Promise<void>;
  setCoScrollIndex: (idx: number) => Promise<void>;
  sendQuickOverlayMessage: (text: string) => Promise<void>;

  // Chats & Friends
  pushBackHandler: (fn: () => void) => () => void;
  consumeTopBackHandler: () => boolean;
  sendMessage: (
    chatId: string,
    text: string,
    imageUrl?: string,
    replyTo?: { id: string; senderName: string; text: string },
    extra?: {
      videoUrl?: string;
      fileAttachment?: ChatFileAttachment;
      voiceNote?: ChatVoiceNote;
    }
  ) => Promise<boolean>;
  unsendMessage: (chatId: string, messageId: string) => Promise<void>;
  deleteMessageForMe: (chatId: string, messageId: string) => Promise<void>;
  deleteChatForMe: (chatId: string) => Promise<void>;
  deleteChatCompletely: (chatId: string) => Promise<void>;
  sendVoiceNote: (
    chatId: string,
    durationSec: number,
    url?: string,
    waveform?: number[],
    mimeType?: string
  ) => Promise<boolean>;
  shareCardToChat: (chatId: string, card: SharedLibraryCard) => Promise<void>;
  openOrCreateDirectChat: (userId: string) => Promise<void>;
  createGroupChat: (name: string, memberIds: string[]) => Promise<void>;
  sendFriendRequest: (toUser: UserProfile) => Promise<void>;
  cancelFriendRequest: (toUserId: string) => Promise<void>;
  acceptFriendRequest: (requestId: string) => Promise<void>;
  declineFriendRequest: (requestId: string) => Promise<void>;
  removeFriend: (userId: string) => Promise<void>;

  // 3D Library Rooms
  createRoom: (opts: {
    name: string;
    theme: RoomTheme;
    visibility: Visibility;
    allowedUids?: string[];
  }) => Promise<LibraryRoom | null>;
  updateRoom: (roomId: string, patch: Partial<Omit<LibraryRoom, 'id' | 'ownerId'>>) => Promise<void>;
  deleteRoom: (roomId: string) => Promise<void>;
  addShelfInRoom: (
    roomId: string,
    opts: { name: string; wall: ShelfWall; rows: number; woodStyle: WoodStyle }
  ) => Promise<void>;
  addItemInRoomShelf: (roomId: string, shelfId: string, item: LibraryItem) => Promise<void>;

  // Legacy Shelves & Sync Groups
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

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Frame-0 SWR hydration directly from localCache keyed by lastSignedInUid
  const initialCache = useMemo(() => {
    const uid = getLastSignedInUid();
    if (!uid) return null;
    return readSwrCache(uid);
  }, []);

  const hasCachedSession = Boolean(initialCache?.userProfile);

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(initialCache?.userProfile ?? null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured || hasCachedSession);
  const [isSyncing, setIsSyncing] = useState(Boolean(isFirebaseConfigured && hasCachedSession));
  const [dataHydrated, setDataHydrated] = useState(hasCachedSession);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  const [rawUsers, setRawUsers] = useState<UserProfile[]>(initialCache?.friends ?? []);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [myShelves, setMyShelves] = useState<Shelf[]>([]);
  const [libraryRooms, setLibraryRooms] = useState<LibraryRoom[]>(initialCache?.libraryRooms ?? []);
  const [syncGroups, setSyncGroups] = useState<SyncGroup[]>([]);
  const [openLibraries, setOpenLibraries] = useState<OpenLibrary[]>([]);
  const [publicPosts, setPublicPosts] = useState<FeedPost[]>(initialCache?.feedPosts ?? []);
  const [friendPosts, setFriendPosts] = useState<FeedPost[]>([]);
  const [specificPosts, setSpecificPosts] = useState<FeedPost[]>([]);
  const [myPosts, setMyPosts] = useState<FeedPost[]>([]);
  const [publicStories, setPublicStories] = useState<Story[]>(initialCache?.stories ?? []);
  const [friendStories, setFriendStories] = useState<Story[]>([]);
  const [specificStories, setSpecificStories] = useState<Story[]>([]);
  const [myStories, setMyStories] = useState<Story[]>([]);
  const [rawChats, setRawChats] = useState<ChatThread[]>(initialCache?.chats ?? []);
  const [decryptedPreviews, setDecryptedPreviews] = useState<Record<string, string>>({});
  const [rawActiveMessages, setRawActiveMessages] = useState<Record<string, ChatMessage[]>>({});
  const [decryptedActiveMessages, setDecryptedActiveMessages] = useState<Record<string, ChatMessage[]>>({});
  const [coScrollDoc, setCoScrollDoc] = useState<CoScrollState>(DEFAULT_COSCROLL);

  const rawCachedTab = initialCache?.lastActiveTab;
  const safeInitialTab: NavTab =
    rawCachedTab === 'search' || rawCachedTab === 'profile' ? rawCachedTab : 'chats';
  const [activeTab, setActiveTabState] = useState<NavTab>(safeInitialTab);
  const [overlayView, setOverlayView] = useState<AppViewOverlay>('none');
  const [viewedUserId, setViewedUserId] = useState<string | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const backStackRef = useRef<Array<() => void>>([]);

  const pushBackHandler = useCallback((fn: () => void) => {
    backStackRef.current.push(fn);
    return () => {
      const idx = backStackRef.current.lastIndexOf(fn);
      if (idx !== -1) backStackRef.current.splice(idx, 1);
    };
  }, []);

  const consumeTopBackHandler = useCallback(() => {
    const top = backStackRef.current.pop();
    if (top) {
      top();
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (!activeChatId) return;
    void clearChatNotification(activeChatId);
    const uid = currentUser?.id ?? initialCache?.userProfile?.id;
    if (!uid) return;
    // Frame-0 synchronous cached decrypted messages load (works offline / Airplane Mode!)
    const syncCached = readCachedMessagesSync(uid, activeChatId);
    if (syncCached.length > 0) {
      setDecryptedActiveMessages((prev) => {
        const existing = prev[activeChatId] ?? [];
        if (existing.length > 0) return prev;
        return { ...prev, [activeChatId]: syncCached };
      });
    }
    // Async full IndexedDB fallback (up to 200 cached messages per chat)
    void readCachedMessagesIdb(uid, activeChatId).then((idbCached) => {
      if (idbCached.length === 0) return;
      setDecryptedActiveMessages((prev) => {
        const existing = prev[activeChatId] ?? [];
        if (existing.length >= idbCached.length) return prev;
        return { ...prev, [activeChatId]: idbCached };
      });
    });
  }, [activeChatId, currentUser?.id, initialCache?.userProfile?.id]);
  const [libraryView, setLibraryView] = useState<LibraryViewMode>('room');
  const [libraryScope, setLibraryScope] = useState<LibraryScope>('mine');
  const [focusedShelfId, setFocusedShelfId] = useState<string | null>(null);
  const [focusedOpenLibId, setFocusedOpenLibId] = useState<string | null>(null);
  const [sharedPreview, setSharedPreview] = useState<{
    shelf?: Shelf;
    item?: LibraryItem;
    room?: LibraryRoom;
  } | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [storyViewerOpen, setStoryViewerOpen] = useState(false);

  // E2EE State — synchronously hydrated from durable storage at frame 0!
  const [e2eeIdentity, setE2eeIdentity] = useState<E2eeLocalInfo | null>(() => {
    const uid = initialCache?.userProfile?.id ?? getLastSignedInUid();
    return uid ? getLocalE2eeIdentitySync(uid) : null;
  });
  const [e2eeBackupModalOpen, setE2eeBackupModalOpen] = useState(false);
  const [e2eeBackupMode, setE2eeBackupMode] = useState<'setup' | 'restore'>('setup');

  // WebRTC Call State
  const [incomingCall, setIncomingCall] = useState<CallDoc | null>(null);
  const [callSession, setCallSession] = useState<CallSession | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [callStats, setCallStats] = useState<CallStats | null>(null);
  const [audioRoutes, setAudioRoutes] = useState<AudioRoutesState>({
    routes: ['earpiece', 'speaker'],
    active: 'earpiece',
  });
  const [callMinimized, setCallMinimized] = useState(false);
  const [lastCallReaction, setLastCallReaction] = useState<{ id: string; emoji: string } | null>(null);
  const callCtrlRef = useRef<ActiveCallController | null>(null);
  const callSessionRef = useRef<CallSession | null>(null);
  const incomingCallRef = useRef<CallDoc | null>(null);
  const stopRingtoneRef = useRef<(() => void) | null>(null);
  const stopRingbackRef = useRef<(() => void) | null>(null);
  const stopHoldChimeRef = useRef<(() => void) | null>(null);
  const lastCallPeerRef = useRef<{ peer: UserProfile; type: CallType; chatId: string } | null>(null);

  useEffect(() => {
    callSessionRef.current = callSession;
  }, [callSession]);
  useEffect(() => {
    incomingCallRef.current = incomingCall;
  }, [incomingCall]);

  const [toast, setToast] = useState<ToastNotice | null>(null);
  const pendingDeepLinkRef = useRef<DeepLinkTarget | null>(parseDeepLinkFromUrl());
  const appliedDefaultsRef = useRef(false);

  const showToast = useCallback((message: string, tone: ToastNotice['tone'] = 'teal') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3000);
  }, []);

  const setActiveTab = useCallback(
    (tab: NavTab) => {
      setActiveTabState(tab);
      if (currentUser?.id) {
        writeSwrCache(currentUser.id, { lastActiveTab: tab });
      }
    },
    [currentUser?.id]
  );

  const openUserProfile = useCallback(
    (uid: string) => {
      if (uid === currentUser?.id) {
        setOverlayView('profile');
      } else {
        setViewedUserId(uid);
        setOverlayView('userProfile');
      }
    },
    [currentUser?.id]
  );

  const settings = useMemo(
    () => mergeSettings(currentUser?.settings),
    [currentUser?.settings]
  );

  // Refs used inside Firestore snapshot callbacks without forcing re-subscriptions
  const activeChatIdRef = useRef<string | null>(null);
  const settingsRef = useRef<UserSettings>(settings);
  const seenChatsInitRef = useRef(false);
  const lastChatUpdatedRef = useRef<Map<string, number>>(new Map());
  const seenReqsInitRef = useRef(false);
  const seenReqIdsRef = useRef<Set<string>>(new Set());
  const seenNotifsInitRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifiedCallIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Real Android Capacitor foreground/background presence + 45s heartbeat
  useEffect(() => {
    if (!currentUser?.id || !isFirebaseConfigured) return;
    return startPresenceManager(currentUser.id, settings.privacy.onlineStatus !== false);
  }, [currentUser?.id, settings.privacy.onlineStatus]);

  // Initialize native Android local notification channels + tap navigation
  useEffect(() => {
    if (!currentUser?.id) return;
    void initLocalNotifications((extra) => {
      if (extra.kind === 'message' && extra.chatId) {
        setOverlayView('none');
        setActiveTabState('chats');
        setActiveChatId(extra.chatId);
      } else if (extra.kind === 'social' && extra.userId) {
        openUserProfile(extra.userId);
      }
    });
    void registerPushTokens(currentUser.id);
  }, [currentUser?.id, openUserProfile]);

  // Apply Light / Dark / System theme and Text Size globally
  useEffect(() => {
    const applyAppearance = () => {
      const root = document.documentElement;
      const theme = settings.appearance.theme;
      const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const isDark = theme === 'dark' || (theme === 'system' && systemDark);
      root.classList.toggle('dark', isDark);

      const fontSizeMap = { small: '14.5px', default: '16px', large: '17.5px' };
      root.style.fontSize = fontSizeMap[settings.appearance.textSize] || '16px';
    };

    applyAppearance();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (mq && settings.appearance.theme === 'system') {
      mq.addEventListener?.('change', applyAppearance);
      return () => mq.removeEventListener?.('change', applyAppearance);
    }
  }, [settings.appearance.theme, settings.appearance.textSize]);

  useEffect(() => {
    if (currentUser && !appliedDefaultsRef.current) {
      appliedDefaultsRef.current = true;
      setLibraryView(mergeSettings(currentUser.settings).library.defaultView);
    }
  }, [currentUser]);

  const loadUserProfile = useCallback(
    async (fbUser: FirebaseUser) => {
      if (!db) return;
      if (isPasswordProviderUnverified(fbUser)) {
        setNeedsEmailVerification(true);
        setNeedsOnboarding(false);
        setCurrentUser(null);
        setDataHydrated(false);
        clearSwrCacheForUid(fbUser.uid);
        return;
      }

      setNeedsEmailVerification(false);
      try {
        const snap = await getDoc(doc(db, 'users', fbUser.uid));
        if (snap.exists()) {
          const data = snap.data() as Omit<UserProfile, 'id'>;
          const profile: UserProfile = {
            ...data,
            id: fbUser.uid,
            isPrivateProfile: data.isPrivateProfile ?? data.settings?.privacy?.isPrivateProfile ?? false,
            settings: mergeSettings(data.settings),
          };
          setCurrentUser(profile);
          writeSwrCache(fbUser.uid, { userProfile: profile });
          setNeedsOnboarding(false);

          // Ensure E2EE identity keypair across Preferences / localStorage / IndexedDB
          try {
            const { identity, needsRestorePrompt } = await ensureE2eeIdentity(fbUser.uid, {
              existingPublic: data.e2ee,
            });
            if (identity) {
              setE2eeIdentity(identity);
            }
            if (needsRestorePrompt) {
              setE2eeBackupMode('restore');
              setE2eeBackupModalOpen(true);
            }
          } catch {
            // Non-blocking fallback
          }
        } else {
          setCurrentUser(null);
          clearSwrCacheForUid(fbUser.uid);
          setNeedsOnboarding(true);
        }
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [showToast]
  );

  // Auth listener (non-blocking if cached session exists!)
  useEffect(() => {
    if (!auth || !db) {
      setAuthReady(true);
      setIsSyncing(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        clearSwrCacheForUid(getLastSignedInUid());
        setCurrentUser(null);
        setE2eeIdentity(null);
        setNeedsEmailVerification(false);
        setNeedsOnboarding(false);
        setDataHydrated(false);
        setRawUsers([]);
        setFriendRequests([]);
        setMyShelves([]);
        setLibraryRooms([]);
        setSyncGroups([]);
        setOpenLibraries([]);
        setPublicPosts([]);
        setFriendPosts([]);
        setSpecificPosts([]);
        setMyPosts([]);
        setRawChats([]);
        setRawActiveMessages({});
        setDecryptedActiveMessages({});
        setActiveChatId(null);
        setOverlayView('none');
        appliedDefaultsRef.current = false;
        setAuthReady(true);
        setIsSyncing(false);
        return;
      }
      setIsSyncing(true);
      await loadUserProfile(fbUser);
      setAuthReady(true);
      setIsSyncing(false);
    });
    return () => unsub();
  }, [loadUserProfile]);

  const refreshAuthVerification = useCallback(async () => {
    if (!auth?.currentUser) return;
    await loadUserProfile(auth.currentUser);
  }, [loadUserProfile]);

  const completeOnboarding = useCallback(
    async (profile: UserProfile) => {
      const merged: UserProfile = {
        ...profile,
        isPrivateProfile: profile.isPrivateProfile ?? false,
        settings: mergeSettings(profile.settings),
      };
      setCurrentUser(merged);
      writeSwrCache(merged.id, { userProfile: merged });
      setNeedsOnboarding(false);
      try {
        const { identity } = await ensureE2eeIdentity(merged.id);
        setE2eeIdentity(identity);
      } catch {
        // Ignore
      }
      showToast(`Welcome to Morsiv, @${profile.username}!`);
    },
    [showToast]
  );

  const signOut = useCallback(async () => {
    if (!auth) return;
    const prevUid = currentUser?.id ?? getLastSignedInUid();
    try {
      callCtrlRef.current?.cleanup();
      callCtrlRef.current = null;
      stopRingtoneRef.current?.();
      stopRingtoneRef.current = null;
      stopRingbackRef.current?.();
      stopRingbackRef.current = null;
      stopHoldChimeRef.current?.();
      stopHoldChimeRef.current = null;
      void stopCallAudio();
      void setKeepScreenOn(false);
      setCallSession(null);
      setIncomingCall(null);
      setCallMinimized(false);
      if (prevUid) {
        await unregisterPushToken(prevUid).catch(() => {});
      }
      clearSwrCacheForUid(prevUid);
      if (Capacitor.isNativePlatform()) {
        await FirebaseAuthentication.signOut().catch(() => {});
      }
      await firebaseSignOut(auth);
      showToast('Signed out', 'slate');
    } catch (err) {
      showToast(formatFirebaseError(err), 'slate');
    }
  }, [currentUser?.id, showToast]);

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
      await idbDeleteIdentity(uid);
      clearSwrCacheForUid(uid);
      if (Capacitor.isNativePlatform()) {
        await FirebaseAuthentication.signOut().catch(() => {});
      }
      setCurrentUser(null);
      setE2eeIdentity(null);
      setNeedsOnboarding(false);
      setOverlayView('none');
      showToast('Account deleted permanently', 'slate');
    } catch (err) {
      showToast(formatFirebaseError(err), 'gold');
      throw err;
    }
  }, [currentUser?.username, showToast]);

  const triggerRefresh = useCallback(() => {
    setIsSyncing(true);
    window.setTimeout(() => setIsSyncing(false), 650);
  }, []);

  // Load local E2EE identity immediately if we already have cached userProfile
  useEffect(() => {
    if (!currentUser?.id || e2eeIdentity) return;
    void getLocalE2eeIdentity(currentUser.id).then((local) => {
      if (local) setE2eeIdentity(local);
    });
  }, [currentUser?.id, e2eeIdentity]);

  // Real-time Firestore listeners (zero composite indexes!)
  useEffect(() => {
    if (!db || !currentUser?.id) return;
    const uid = currentUser.id;
    const readyFlags = new Set<string>();
    const markReady = (key: string) => {
      readyFlags.add(key);
      if (readyFlags.size >= 4) {
        setDataHydrated(true);
        setIsSyncing(false);
      }
    };

    const unsubs: Array<() => void> = [];

    // 0. Live current user profile
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Omit<UserProfile, 'id'>;
            const merged: UserProfile = {
              ...data,
              id: uid,
              isPrivateProfile:
                data.isPrivateProfile ?? data.settings?.privacy?.isPrivateProfile ?? false,
              settings: mergeSettings(data.settings),
            };
            setCurrentUser(merged);
            writeSwrCache(uid, { userProfile: merged });
          }
        },
        () => {}
      )
    );

    // 1. Public Users
    unsubs.push(
      onSnapshot(
        collection(db, 'users'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) }))
            .filter((u) => u.id !== uid);
          setRawUsers(list);
          writeSwrCache(uid, { friends: list.slice(0, 60) });
          markReady('users');
        },
        () => markReady('users')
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
          if (seenReqsInitRef.current && settingsRef.current.notifications.master && settingsRef.current.notifications.friendRequests) {
            list.forEach((req) => {
              if (
                req.toUid === uid &&
                req.status === 'pending' &&
                !seenReqIdsRef.current.has(req.id)
              ) {
                void notifySocial({
                  title: 'New Contact Request',
                  body: `${req.fromName} (@${req.fromUsername}) wants to connect`,
                  userId: req.fromUid,
                });
                showToast(`${req.fromName} sent a request`);
              }
            });
          }
          seenReqIdsRef.current = new Set(list.map((r) => r.id));
          seenReqsInitRef.current = true;
          setFriendRequests(list);
          markReady('requests');
        },
        () => markReady('requests')
      )
    );

    // 2b. Social notifications (@mentions, post tags)
    unsubs.push(
      onSnapshot(
        collection(db, 'users', uid, 'notifications'),
        (snap) => {
          if (seenNotifsInitRef.current && settingsRef.current.notifications.master) {
            snap.docChanges().forEach((change) => {
              if (change.type === 'added' && !seenNotifIdsRef.current.has(change.doc.id)) {
                const n = change.doc.data() as {
                  title?: string;
                  text?: string;
                  fromName?: string;
                  fromUid?: string;
                  type?: string;
                };
                void notifySocial({
                  title: n.type === 'tag' ? 'Tagged in a post' : 'New Mention',
                  body: n.text || `${n.fromName ?? 'Someone'} mentioned you`,
                  userId: n.fromUid,
                });
              }
            });
          }
          seenNotifIdsRef.current = new Set(snap.docs.map((d) => d.id));
          seenNotifsInitRef.current = true;
        },
        () => {}
      )
    );

    // 3. 3D Library Rooms under `users/{uid}/libraryRooms`
    unsubs.push(
      onSnapshot(
        roomsCollection(uid),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryRoom, 'id'>) }))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          setLibraryRooms(list);
          writeSwrCache(uid, { libraryRooms: list });
          markReady('rooms');
        },
        () => markReady('rooms')
      )
    );

    // 4. Legacy 2D Shelves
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

    // 5. Sync Groups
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

    // 6. Open Libraries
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

    // 7. Feed Posts: public, friends, specific (allowedUids), and own
    const mapPost = (d: { id: string; data: () => Record<string, unknown> }): FeedPost => {
      const data = d.data() as Omit<FeedPost, 'id' | 'likedByMe'>;
      const likedBy = Array.isArray(data.likedBy) ? data.likedBy : [];
      return {
        ...data,
        id: d.id,
        likedBy,
        likes: likedBy.length,
        likedByMe: likedBy.includes(uid),
        comments: Array.isArray(data.comments) ? data.comments : [],
        allowedUids: Array.isArray(data.allowedUids) ? data.allowedUids : [],
        hashtags: Array.isArray(data.hashtags) ? data.hashtags : [],
      };
    };

    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('visibility', '==', 'public')),
        (snap) => setPublicPosts(snap.docs.map(mapPost)),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('visibility', '==', 'friends')),
        (snap) => setFriendPosts(snap.docs.map(mapPost)),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('allowedUids', 'array-contains', uid)),
        (snap) => setSpecificPosts(snap.docs.map(mapPost)),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('authorId', '==', uid)),
        (snap) => setMyPosts(snap.docs.map(mapPost)),
        () => {}
      )
    );

    // 7b. Active 24h Stories (simple single-field queries, filtered for expiresAt > now client-side)
    const mapStory = (d: { id: string; data: () => Record<string, unknown> }): Story => {
      const data = d.data() as Omit<Story, 'id'>;
      return {
        ...data,
        id: d.id,
        viewedBy: Array.isArray(data.viewedBy) ? data.viewedBy : [],
        allowedUids: Array.isArray(data.allowedUids) ? data.allowedUids : [],
      };
    };
    const isUnexpired = (s: Story) => (s.expiresAt ?? 0) > Date.now();
    unsubs.push(
      onSnapshot(
        query(collection(db, 'stories'), where('visibility', '==', 'public')),
        (snap) => setPublicStories(snap.docs.map(mapStory).filter(isUnexpired)),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'stories'), where('visibility', '==', 'friends')),
        (snap) => setFriendStories(snap.docs.map(mapStory).filter(isUnexpired)),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'stories'), where('allowedUids', 'array-contains', uid)),
        (snap) => setSpecificStories(snap.docs.map(mapStory).filter(isUnexpired)),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'stories'), where('authorId', '==', uid)),
        (snap) => setMyStories(snap.docs.map(mapStory).filter(isUnexpired)),
        () => {}
      )
    );

    // 8. Chats involving me (also marks delivered status & fires local message notifications for recipient)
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

          list.forEach((c) => {
            // CRITICAL: Only recipient marks delivered — sender NEVER marks their own message delivered!
            if (
              c.lastMessageSenderId &&
              c.lastMessageSenderId !== uid &&
              c.lastMessageStatus === 'sent' &&
              db
            ) {
              void updateDoc(doc(db, 'chats', c.id), {
                lastMessageStatus: 'delivered',
              }).catch(() => {});
            }

            // Fire local notification only after initial load for brand-new incoming updates
            const prevTs = lastChatUpdatedRef.current.get(c.id) ?? 0;
            const nextTs = c.updatedAtMs ?? 0;
            if (
              seenChatsInitRef.current &&
              nextTs > prevTs &&
              c.lastMessageSenderId &&
              c.lastMessageSenderId !== uid
            ) {
              const viewingThisChat =
                activeChatIdRef.current === c.id && document.visibilityState === 'visible';
              const s = settingsRef.current;
              if (!viewingThisChat && s.notifications.master && s.notifications.messages) {
                void notifyNewMessage({
                  senderName: c.name || 'New message',
                  body:
                    c.previewText && c.previewText !== 'Encrypted message'
                      ? c.previewText
                      : 'New encrypted message',
                  chatId: c.id,
                  soundEnabled: s.notifications.soundsHaptics,
                });
              }
            }
            lastChatUpdatedRef.current.set(c.id, nextTs);
          });
          seenChatsInitRef.current = true;
          setRawChats(list);
          markReady('chats');
        },
        () => markReady('chats')
      )
    );

    // 9. Global Live Co-Scroll Room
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
            postId: data.postId ?? null,
            participantIds: data.participantIds ?? [],
            liveMessages: freshMessages,
          });
        },
        () => {}
      )
    );

    // 10. Global Incoming WebRTC Calls listener (ignoring stale > 60s calls)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'calls'), where('calleeId', '==', uid)),
        (snap) => {
          const now = Date.now();
          const activeIncoming = snap.docs
            .map((d) => d.data() as CallDoc)
            .filter(
              (c) =>
                (c.status === 'calling' || c.status === 'ringing') &&
                now - (c.createdAt ?? 0) < 60000
            )
            .sort((a, b) => b.createdAt - a.createdAt)[0];

          if (activeIncoming) {
            const busyWithOther =
              (callCtrlRef.current && callCtrlRef.current.callId !== activeIncoming.callId) ||
              (callSessionRef.current && callSessionRef.current.callId !== activeIncoming.callId) ||
              (incomingCallRef.current && incomingCallRef.current.callId !== activeIncoming.callId);

            if (busyWithOther) {
              void markCallBusy(activeIncoming.callId);
              return;
            }

            if (activeIncoming.status === 'calling') {
              void acknowledgeCallRinging(activeIncoming.callId);
            }

            if (!callCtrlRef.current) {
              setIncomingCall({ ...activeIncoming, status: 'ringing' });
            }
          } else {
            setIncomingCall(null);
          }
        },
        () => {}
      )
    );

    const safetyTimeout = window.setTimeout(() => {
      setDataHydrated(true);
      setIsSyncing(false);
    }, 2500);

    return () => {
      window.clearTimeout(safetyTimeout);
      unsubs.forEach((u) => u());
    };
  }, [currentUser?.id]);

  // Play / stop real native system ringtone + gentle Web Audio fallback + vibration for incoming calls
  useEffect(() => {
    if (incomingCall && !callSession) {
      stopRingtoneRef.current?.();
      void startNativeRingtone();
      stopRingtoneRef.current = startWebAudioRingtone();
      try {
        navigator.vibrate?.([400, 200, 400]);
      } catch {
        // Ignore on unsupported devices
      }
      if (notifiedCallIdRef.current !== incomingCall.callId && settingsRef.current.notifications.master) {
        notifiedCallIdRef.current = incomingCall.callId;
        void notifyIncomingCall({
          callerName: incomingCall.callerName || 'Someone',
          type: incomingCall.type,
          callId: incomingCall.callId,
        });
      }
    } else {
      void stopNativeRingtone();
      stopRingtoneRef.current?.();
      stopRingtoneRef.current = null;
    }
    return () => {
      void stopNativeRingtone();
      stopRingtoneRef.current?.();
      stopRingtoneRef.current = null;
    };
  }, [incomingCall, callSession]);

  // Play native ToneGenerator ringback + Web Audio ringback during 'calling' & 'ringing'
  useEffect(() => {
    if (
      callSession &&
      callSession.direction === 'outgoing' &&
      !callSession.error &&
      (callSession.status === 'calling' || callSession.status === 'ringing')
    ) {
      stopRingbackRef.current?.();
      void startNativeRingback();
      stopRingbackRef.current = startWebAudioRingback();
    } else {
      void stopNativeRingback();
      stopRingbackRef.current?.();
      stopRingbackRef.current = null;
    }
    return () => {
      void stopNativeRingback();
      stopRingbackRef.current?.();
      stopRingbackRef.current = null;
    };
  }, [callSession?.callId, callSession?.direction, callSession?.status, callSession?.error]);

  // Hold chime while call is on hold (for either side)
  useEffect(() => {
    if (callSession && callSession.status === 'connected' && callSession.holdBy) {
      stopHoldChimeRef.current?.();
      stopHoldChimeRef.current = startHoldChime();
    } else {
      stopHoldChimeRef.current?.();
      stopHoldChimeRef.current = null;
    }
    return () => {
      stopHoldChimeRef.current?.();
      stopHoldChimeRef.current = null;
    };
  }, [callSession?.callId, callSession?.status, callSession?.holdBy]);

  // Keep screen awake during active video calls
  useEffect(() => {
    const keepOn = Boolean(
      callSession &&
        callSession.type === 'video' &&
        !callSession.error &&
        (callSession.status === 'calling' ||
          callSession.status === 'ringing' ||
          callSession.status === 'connected')
    );
    void setKeepScreenOn(keepOn);
  }, [callSession?.callId, callSession?.type, callSession?.status, callSession?.error]);

  // Real-time messages listener for active open chat + real delivered/read receipts
  useEffect(() => {
    if (!db || !activeChatId || !currentUser) return;
    const myUid = currentUser.id;
    const unsub = onSnapshot(
      collection(db, 'chats', activeChatId, 'messages'),
      (snap) => {
        const msgs = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));
        setRawActiveMessages((prev) => ({ ...prev, [activeChatId]: msgs }));

        // Mark deliveredTo & readBy ONLY on incoming messages (sender NEVER marks their own!)
        if (!db) return;
        const canSendRead =
          document.visibilityState === 'visible' &&
          settingsRef.current.privacy.readReceipts !== false;
        const chatMeta = rawChats.find((c) => c.id === activeChatId);
        const peerId = chatMeta && !chatMeta.isGroup
          ? chatMeta.memberIds.find((id) => id !== myUid)
          : null;
        const peer = peerId ? rawUsers.find((u) => u.id === peerId) : null;
        const bothAllowRead =
          canSendRead && (!peer || peer.settings?.privacy?.readReceipts !== false);

        let markedAnyRead = false;
        msgs.forEach((m) => {
          if (m.senderId === myUid || m.unsent) return;
          const deliveredTo = Array.isArray(m.deliveredTo) ? m.deliveredTo : [];
          const readBy = Array.isArray(m.readBy) ? m.readBy : [];
          const needsDelivered = !deliveredTo.includes(myUid);
          const needsRead = bothAllowRead && !readBy.includes(myUid);
          if (needsDelivered || needsRead) {
            const patch: Record<string, unknown> = {};
            if (needsDelivered) patch.deliveredTo = arrayUnion(myUid);
            if (needsRead) {
              patch.readBy = arrayUnion(myUid);
              markedAnyRead = true;
            }
            void updateDoc(doc(db!, 'chats', activeChatId, 'messages', m.id), patch).catch(() => {});
          }
        });

        if (
          markedAnyRead ||
          (bothAllowRead &&
            chatMeta?.lastMessageSenderId &&
            chatMeta.lastMessageSenderId !== myUid &&
            chatMeta.lastMessageStatus !== 'read')
        ) {
          void updateDoc(doc(db!, 'chats', activeChatId), {
            lastMessageStatus: 'read',
          }).catch(() => {});
        }
      },
      (err) => showToast(formatFirebaseError(err), 'slate')
    );
    return () => unsub();
  }, [activeChatId, currentUser, rawChats, rawUsers, showToast]);

  // Decrypt active chat messages whenever raw messages / peer key / local key updates
  useEffect(() => {
    if (!activeChatId || !currentUser) return;
    const rawList = rawActiveMessages[activeChatId] ?? [];
    if (rawList.length === 0) return;
    const chat = rawChats.find((c) => c.id === activeChatId);
    const peerId = chat && !chat.isGroup ? chat.memberIds.find((id) => id !== currentUser.id) : null;
    const peer = peerId ? rawUsers.find((u) => u.id === peerId) : null;
    const peerE2ee: UserE2eePublic | undefined = peer?.e2ee;

    let cancelled = false;
    (async () => {
      // Restore durable identity (@capacitor/preferences -> localStorage -> IndexedDB) BEFORE decrypting
      let activeIdentity = e2eeIdentity;
      if (!activeIdentity) {
        activeIdentity = await getLocalE2eeIdentity(currentUser.id);
        if (activeIdentity && !cancelled) {
          setE2eeIdentity(activeIdentity);
        }
      }

      // Build map of already-decrypted cached messages so a transient key-load race NEVER overwrites good plaintext
      const existingCached = [
        ...readCachedMessagesSync(currentUser.id, activeChatId),
        ...(decryptedActiveMessages[activeChatId] ?? []),
      ];
      const cachedById = new Map<string, ChatMessage>();
      existingCached.forEach((m) => {
        if (m && m.id && !m.unsent && m.e2eeState !== 'undecryptable') {
          cachedById.set(m.id, m);
        }
      });

      const visibleRaw = rawList.filter(
        (m) => !m.unsent && !(Array.isArray(m.deletedFor) && m.deletedFor.includes(currentUser.id))
      );
      const decrypted = await Promise.all(
        visibleRaw.map(async (m): Promise<ChatMessage> => {
          if (m.v === 1 && m.ciphertext && m.iv) {
            const cachedGood = cachedById.get(m.id);
            if (!activeIdentity || !peerE2ee?.publicKeyJwk) {
              if (cachedGood) {
                return {
                  ...cachedGood,
                  deliveredTo: m.deliveredTo ?? cachedGood.deliveredTo,
                  readBy: m.readBy ?? cachedGood.readBy,
                };
              }
              return {
                ...m,
                text: 'Encrypted with a previous security key',
                e2eeState: 'undecryptable',
              };
            }
            const plain = await decryptChatPayload({
              chatId: activeChatId,
              myIdentity: activeIdentity,
              peerE2ee,
              encrypted: { ciphertext: m.ciphertext, iv: m.iv },
            });
            if (!plain) {
              if (cachedGood) {
                return {
                  ...cachedGood,
                  deliveredTo: m.deliveredTo ?? cachedGood.deliveredTo,
                  readBy: m.readBy ?? cachedGood.readBy,
                };
              }
              return {
                ...m,
                text: 'Encrypted with a previous security key',
                e2eeState: 'undecryptable',
              };
            }
            return {
              ...m,
              text: plain.text,
              imageUrl: plain.imageUrl,
              videoUrl: plain.videoUrl,
              fileAttachment: plain.fileAttachment,
              voiceNote: plain.voiceNote,
              replyTo: plain.replyTo,
              e2eeState: 'encrypted',
            };
          }
          // Legacy unencrypted message fallback
          return { ...m, e2eeState: 'legacy' };
        })
      );
      if (!cancelled) {
        setDecryptedActiveMessages((prev) => ({ ...prev, [activeChatId]: decrypted }));
        writeCachedMessages(currentUser.id, activeChatId, decrypted);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeChatId, rawActiveMessages, rawChats, rawUsers, currentUser, e2eeIdentity]);

  // Decrypt lastMessageEncrypted previews for Chats list
  useEffect(() => {
    if (!currentUser || !e2eeIdentity || rawChats.length === 0) return;
    let cancelled = false;
    (async () => {
      const nextMap: Record<string, string> = {};
      await Promise.all(
        rawChats.map(async (c) => {
          if (c.isGroup || !c.lastMessageEncrypted?.ciphertext) return;
          const peerId = c.memberIds.find((id) => id !== currentUser.id);
          const peer = rawUsers.find((u) => u.id === peerId);
          if (!peer?.e2ee?.publicKeyJwk) {
            nextMap[c.id] = 'Encrypted message';
            return;
          }
          const dec = await decryptChatPayload({
            chatId: c.id,
            myIdentity: e2eeIdentity,
            peerE2ee: peer.e2ee,
            encrypted: c.lastMessageEncrypted,
          });
          if (!dec) {
            nextMap[c.id] = 'Encrypted with a previous security key';
          } else if (dec.text) {
            nextMap[c.id] = dec.text;
          } else if (dec.voiceNote) {
            nextMap[c.id] = `🎤 Voice note (0:${String(dec.voiceNote.durationSec).padStart(2, '0')})`;
          } else if (dec.fileAttachment) {
            nextMap[c.id] = `📎 ${dec.fileAttachment.name}`;
          } else if (dec.videoUrl) {
            nextMap[c.id] = '🎥 Video';
          } else if (dec.imageUrl) {
            nextMap[c.id] = '📷 Photo';
          } else {
            nextMap[c.id] = '';
          }
        })
      );
      if (!cancelled) setDecryptedPreviews(nextMap);
    })();
    return () => {
      cancelled = true;
    };
  }, [rawChats, rawUsers, currentUser, e2eeIdentity]);

  // Handle deep-link sharing
  useEffect(() => {
    const target = pendingDeepLinkRef.current;
    if (!target || !db || !currentUser) return;
    pendingDeepLinkRef.current = null;

    (async () => {
      try {
        if (target.kind === 'user') {
          openUserProfile(target.id);
        } else if (target.kind === 'room' && target.ownerUid) {
          const snap = await getDoc(doc(db!, 'users', target.ownerUid, 'libraryRooms', target.id));
          if (snap.exists()) {
            const room = { id: snap.id, ...(snap.data() as Omit<LibraryRoom, 'id'>) };
            setSharedPreview({ room });
            setActiveTabState('library');
          }
        } else if (target.kind === 'shelf') {
          const snap = await getDoc(doc(db!, 'shelves', target.id));
          if (snap.exists()) {
            setSharedPreview({ shelf: { id: snap.id, ...(snap.data() as Omit<Shelf, 'id'>) } });
            setActiveTabState('library');
          }
        } else if (target.kind === 'book' && target.shelfId) {
          const snap = await getDoc(doc(db!, 'shelves', target.shelfId));
          if (snap.exists()) {
            const shelf = { id: snap.id, ...(snap.data() as Omit<Shelf, 'id'>) };
            const item = shelf.items.find((i) => i.id === target.id);
            setSharedPreview(item ? { shelf, item } : { shelf });
            setActiveTabState('library');
          }
        }
        window.history.replaceState({}, '', window.location.pathname);
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    })();
  }, [currentUser, openUserProfile, showToast]);

  const blockedIds = useMemo(
    () => new Set(currentUser?.blockedUserIds ?? []),
    [currentUser?.blockedUserIds]
  );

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
        isPrivateProfile: u.isPrivateProfile ?? u.settings?.privacy?.isPrivateProfile ?? false,
        usernameLower: (u.usernameLower || u.username || '').toLowerCase(),
        fullNameLower: (u.fullNameLower || u.name || '').toLowerCase(),
        isFriend: accepted,
        hasPendingOutgoing: outgoing,
        hasPendingIncoming: incoming,
      };
    });
  }, [rawUsers, friendRequests, currentUser?.id]);

  const approvedFriendIds = useMemo(
    () => new Set(users.filter((u) => u.isFriend).map((u) => u.id)),
    [users]
  );

  // Merge posts cleanly enforcing visibility rules
  const feedPosts: FeedPost[] = useMemo(() => {
    const uid = currentUser?.id;
    const map = new Map<string, FeedPost>();
    [...publicPosts, ...friendPosts, ...specificPosts, ...myPosts].forEach((p) => {
      if (blockedIds.has(p.authorId)) return;
      if (p.authorId === uid) {
        map.set(p.id, p);
        return;
      }
      if (p.visibility === 'public') map.set(p.id, p);
      else if (p.visibility === 'friends' && approvedFriendIds.has(p.authorId)) map.set(p.id, p);
      else if (p.visibility === 'specific' && uid && (p.allowedUids ?? []).includes(uid)) {
        map.set(p.id, p);
      }
    });
    const sorted = Array.from(map.values()).sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
    return sorted;
  }, [publicPosts, friendPosts, specificPosts, myPosts, blockedIds, approvedFriendIds, currentUser?.id]);

  // Cache feedPosts silently in SWR cache
  useEffect(() => {
    if (currentUser?.id && feedPosts.length > 0) {
      writeSwrCache(currentUser.id, { feedPosts });
    }
  }, [currentUser?.id, feedPosts]);

  // Hydrate chats with decrypted previews & active messages
  const chats: ChatThread[] = useMemo(() => {
    const uid = currentUser?.id;
    const list = rawChats.map((c) => {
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
          online = peer.online && (peer.settings?.privacy?.onlineStatus ?? true);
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
        previewText: decryptedPreviews[c.id] ?? c.previewText,
        messages: decryptedActiveMessages[c.id] ?? [],
      };
    });
    return list;
  }, [rawChats, rawUsers, decryptedPreviews, decryptedActiveMessages, currentUser?.id]);

  useEffect(() => {
    if (currentUser?.id && chats.length > 0) {
      writeSwrCache(currentUser.id, { chats });
    }
  }, [currentUser?.id, chats]);

  const stories: Story[] = useMemo(() => {
    const uid = currentUser?.id;
    const now = Date.now();
    const map = new Map<string, Story>();
    [...publicStories, ...friendStories, ...specificStories, ...myStories].forEach((s) => {
      if ((s.expiresAt ?? 0) <= now) return;
      if (blockedIds.has(s.authorId)) return;
      if (s.authorId === uid) {
        map.set(s.id, s);
        return;
      }
      if (s.visibility === 'public') map.set(s.id, s);
      else if (s.visibility === 'friends' && approvedFriendIds.has(s.authorId)) map.set(s.id, s);
      else if (s.visibility === 'specific' && uid && (s.allowedUids ?? []).includes(uid)) {
        map.set(s.id, s);
      }
    });
    return Array.from(map.values()).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  }, [publicStories, friendStories, specificStories, myStories, blockedIds, approvedFriendIds, currentUser?.id]);

  useEffect(() => {
    if (currentUser?.id) {
      writeSwrCache(currentUser.id, { stories });
    }
  }, [currentUser?.id, stories]);

  const state: AppState = useMemo(
    () => ({
      currentUser,
      users,
      friendRequests,
      myShelves,
      libraryRooms,
      syncGroups,
      openLibraries,
      feedPosts,
      stories,
      chats,
      coScroll: coScrollDoc,
    }),
    [currentUser, users, friendRequests, myShelves, libraryRooms, syncGroups, openLibraries, feedPosts, stories, chats, coScrollDoc]
  );

  // E2EE Modal Controls
  const openE2eeBackupModal = useCallback((mode: 'setup' | 'restore') => {
    setE2eeBackupMode(mode);
    setE2eeBackupModalOpen(true);
  }, []);
  const closeE2eeBackupModal = useCallback(() => setE2eeBackupModalOpen(false), []);

  const restoreE2eeWithPin = useCallback(
    async (pin: string) => {
      if (!currentUser) return;
      const restored = await restoreE2eeFromPinBackup(currentUser.id, pin);
      setE2eeIdentity(restored);
      showToast('Encryption keys restored!');
    },
    [currentUser, showToast]
  );

  const resetE2eeKeypair = useCallback(async () => {
    if (!currentUser) return;
    const { identity } = await ensureE2eeIdentity(currentUser.id, {
      forceNewKey: true,
      existingPublic: currentUser.e2ee,
    });
    setE2eeIdentity(identity);
    showToast('New encryption key generated for this device', 'gold');
  }, [currentUser, showToast]);

  // WebRTC Calling Controls (getUserMedia called directly inside user tap handler!)
  const startCall = useCallback(
    async (peer: UserProfile, type: CallType, chatIdOverride?: string) => {
      if (!currentUser || !db) {
        showToast('Please sign in first to place a call.', 'gold');
        return;
      }
      const chatId = chatIdOverride ?? deterministicPairId(currentUser.id, peer.id);
      const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      lastCallPeerRef.current = { peer, type, chatId };

      void hapticLight();
      callCtrlRef.current?.cleanup();
      callCtrlRef.current = null;
      setLocalStream(null);
      setRemoteStream(null);
      setCallStats(null);
      setCallMinimized(false);
      setLastCallReaction(null);

      // Unlock Web Audio synchronously inside user tap gesture so ringback is always audible
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const tmp = new AudioCtx();
          void tmp.resume().finally(() => void tmp.close().catch(() => {}));
        }
      } catch {
        // Ignore on unsupported WebViews
      }

      // Open CallOverlay IMMEDIATELY in 'calling' state (NEVER block early on missing hasPushEnabled!)
      setCallSession({
        callId,
        chatId,
        direction: 'outgoing',
        type,
        status: 'calling',
        peerId: peer.id,
        peerName: peer.name,
        peerHandle: `@${peer.username}`,
        peerAvatar: peer.photoUrl,
        peerInitial: peer.initial,
        peerAvatarBg: peer.avatarBg,
        peerAvatarInk: peer.avatarInk,
        muted: false,
        cameraOff: type === 'audio',
        frontCamera: true,
        mirrorFront: true,
        speakerOn: type === 'video',
        holdBy: null,
        startedAt: Date.now(),
        error: null,
      });

      const finishAndReset = (delayMs: number) => {
        void stopCallAudio();
        void setKeepScreenOn(false);
        window.setTimeout(() => {
          setCallSession(null);
          setLocalStream(null);
          setRemoteStream(null);
          setCallStats(null);
          setCallMinimized(false);
          callCtrlRef.current = null;
        }, delayMs);
      };

      try {
        try {
          const audioState = await startCallAudio(type);
          setAudioRoutes(audioState);
          setCallSession((prev) =>
            prev ? { ...prev, speakerOn: audioState.active === 'speaker' } : null
          );
        } catch (audioErr) {
          console.warn('[Morsiv Call] startCallAudio error (continuing):', audioErr);
        }

        const iceServers = await buildIceServers();
        const ctrl = new ActiveCallController(callId, iceServers);
        callCtrlRef.current = ctrl;

        const local = await ctrl.acquireMedia(type);
        setLocalStream(local);

        await ctrl.startOutgoing({
          callDoc: {
            callId,
            chatId,
            type,
            callerId: currentUser.id,
            callerName: currentUser.name,
            callerHandle: `@${currentUser.username}`,
            callerAvatar: currentUser.photoUrl,
            calleeId: peer.id,
            calleeName: peer.name,
            calleeHandle: `@${peer.username}`,
            calleeAvatar: peer.photoUrl,
          },
          onRemoteTrack: (stream) => setRemoteStream(new MediaStream(stream.getTracks())),
          onStatusChange: (status, holdBy) => {
            setCallSession((prev) => {
              if (!prev) return null;
              const nextHold = holdBy !== undefined ? holdBy : prev.holdBy;
              if (nextHold !== prev.holdBy && callCtrlRef.current) {
                // Ensure audio tracks reflect remote hold state
                const held = Boolean(nextHold);
                callCtrlRef.current.remoteStream.getAudioTracks().forEach((t) => {
                  t.enabled = !held;
                });
                if (!prev.muted) {
                  callCtrlRef.current.localStream?.getAudioTracks().forEach((t) => {
                    t.enabled = !held;
                  });
                }
              }
              return {
                ...prev,
                status,
                holdBy: nextHold,
                connectedAt: status === 'connected' ? prev.connectedAt ?? Date.now() : prev.connectedAt,
              };
            });

            if (status === 'ended' || status === 'declined' || status === 'busy') {
              showToast(
                status === 'declined'
                  ? `${peer.name} declined the call`
                  : status === 'busy'
                    ? `${peer.name} is on another call`
                    : 'Call ended',
                'slate'
              );
              if (status === 'busy') {
                void stopCallAudio();
                void setKeepScreenOn(false);
                callCtrlRef.current = null;
                return;
              }
              finishAndReset(600);
            } else if (status === 'offline' || status === 'missed') {
              void stopCallAudio();
              void setKeepScreenOn(false);
              callCtrlRef.current = null;
              if (status === 'missed') {
                showToast('No answer', 'slate');
                window.setTimeout(() => {
                  setCallSession((p) => (p?.status === 'missed' ? null : p));
                  setLocalStream(null);
                  setRemoteStream(null);
                  setCallStats(null);
                  setCallMinimized(false);
                }, 1400);
              }
            }
          },
          onStats: (stats) => setCallStats(stats),
          onReaction: (emoji) => {
            const id = `${Date.now()}-${Math.random()}`;
            setLastCallReaction({ id, emoji });
            window.setTimeout(() => {
              setLastCallReaction((prev) => (prev?.id === id ? null : prev));
            }, 2200);
          },
          onNoAckTimeout: () => {
            void sendPushNotification({
              targetUid: peer.id,
              type: 'call_cancel',
              title: 'Missed call',
              body: `Call from ${currentUser.name} timed out`,
              data: { callId },
            });
          },
          onMissedTimeout: () => {
            void sendPushNotification({
              targetUid: peer.id,
              type: 'call_cancel',
              title: 'Missed call',
              body: `Missed ${type} call from ${currentUser.name}`,
              data: { callId },
            });
            void sendPushNotification({
              targetUid: peer.id,
              type: 'social',
              title: `Missed ${type} call`,
              body: `${currentUser.name} tried to call you`,
              data: { userId: currentUser.id, chatId },
            });
            if (db) {
              const now = Date.now();
              void addDoc(collection(db, 'chats', chatId, 'messages'), {
                senderId: currentUser.id,
                senderName: currentUser.name,
                text: `Missed ${type} call`,
                isSystem: true,
                timestamp: nowTimeLabel(),
                createdAtMs: now,
                status: 'sent',
              }).catch(() => {});
              void updateDoc(doc(db, 'chats', chatId), {
                previewText: `Missed ${type} call`,
                previewType: type === 'video' ? 'missed_video' : 'missed_voice',
                updatedAtMs: now,
              }).catch(() => {});
            }
          },
          onConnectionFailed: (msg) => {
            showToast(msg, 'slate');
            setCallSession((prev) => (prev ? { ...prev, error: msg } : null));
          },
        });

        // Fire high-priority background FCM push so killed Android devices wake up and ring!
        void sendPushNotification({
          targetUid: peer.id,
          type: 'incoming_call',
          title: currentUser.name,
          body: `Incoming ${type} call`,
          data: {
            callId,
            chatId,
            callerId: currentUser.id,
            callerName: currentUser.name,
            callType: type,
          },
        });
      } catch (err) {
        callCtrlRef.current?.cleanup();
        callCtrlRef.current = null;
        void stopCallAudio();
        void setKeepScreenOn(false);
        setLocalStream(null);
        const errName = (err as Error)?.name || '';
        const errCode = (err as { code?: string })?.code || '';
        const friendly =
          errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
            ? type === 'video'
              ? 'Camera/Microphone permission denied — allow Camera & Microphone in Android App Settings.'
              : 'Microphone permission denied — allow Microphone in Android App Settings.'
            : errName === 'NotFoundError'
              ? 'No microphone or camera detected on this device.'
              : errCode === 'permission-denied'
                ? 'Call blocked by Firestore rules — make sure updated rules are deployed.'
                : formatFirebaseError(err);
        showToast(friendly, 'gold');
        setCallSession((prev) => (prev ? { ...prev, error: friendly, status: 'ended' } : null));
      }
    },
    [currentUser, showToast]
  );

  const acceptCall = useCallback(async () => {
    if (!incomingCall || !currentUser) return;
    const callDoc = incomingCall;
    setIncomingCall(null);
    stopRingtoneRef.current?.();
    void hapticLight();

    setLocalStream(null);
    setRemoteStream(null);
    setCallStats(null);
    setCallMinimized(false);
    setLastCallReaction(null);
    setCallSession({
      callId: callDoc.callId,
      chatId: callDoc.chatId,
      direction: 'incoming',
      type: callDoc.type,
      status: 'ringing',
      peerId: callDoc.callerId,
      peerName: callDoc.callerName,
      peerHandle: callDoc.callerHandle ?? '',
      peerAvatar: callDoc.callerAvatar ?? undefined,
      peerInitial: callDoc.callerName.charAt(0).toUpperCase() || 'M',
      peerAvatarBg: '#E6F6F6',
      peerAvatarInk: '#0B6362',
      muted: false,
      cameraOff: callDoc.type === 'audio',
      frontCamera: true,
      mirrorFront: true,
      speakerOn: callDoc.type === 'video',
      holdBy: null,
      startedAt: Date.now(),
      error: null,
    });

    try {
      try {
        const audioState = await startCallAudio(callDoc.type);
        setAudioRoutes(audioState);
        setCallSession((prev) =>
          prev ? { ...prev, speakerOn: audioState.active === 'speaker' } : null
        );
      } catch (audioErr) {
        console.warn('[Morsiv Call] acceptCall startCallAudio error (continuing):', audioErr);
      }

      const iceServers = await buildIceServers();
      const ctrl = new ActiveCallController(callDoc.callId, iceServers);
      callCtrlRef.current = ctrl;

      const local = await ctrl.acquireMedia(callDoc.type);
      setLocalStream(local);
      setCallSession((prev) =>
        prev ? { ...prev, status: 'connected', connectedAt: Date.now() } : null
      );

      await ctrl.acceptIncoming({
        callDoc,
        onRemoteTrack: (stream) => setRemoteStream(new MediaStream(stream.getTracks())),
        onStatusChange: (status, holdBy) => {
          setCallSession((prev) => {
            if (!prev) return null;
            const nextHold = holdBy !== undefined ? holdBy : prev.holdBy;
            if (nextHold !== prev.holdBy && callCtrlRef.current) {
              const held = Boolean(nextHold);
              callCtrlRef.current.remoteStream.getAudioTracks().forEach((t) => {
                t.enabled = !held;
              });
              if (!prev.muted) {
                callCtrlRef.current.localStream?.getAudioTracks().forEach((t) => {
                  t.enabled = !held;
                });
              }
            }
            return { ...prev, status, holdBy: nextHold };
          });
          if (status === 'ended' || status === 'declined' || status === 'missed') {
            showToast('Call ended', 'slate');
            void stopCallAudio();
            void setKeepScreenOn(false);
            window.setTimeout(() => {
              setCallSession(null);
              setLocalStream(null);
              setRemoteStream(null);
              setCallStats(null);
              setCallMinimized(false);
              callCtrlRef.current = null;
            }, 400);
          }
        },
        onStats: (stats) => setCallStats(stats),
        onReaction: (emoji) => {
          const id = `${Date.now()}-${Math.random()}`;
          setLastCallReaction({ id, emoji });
          window.setTimeout(() => {
            setLastCallReaction((prev) => (prev?.id === id ? null : prev));
          }, 2200);
        },
        onConnectionFailed: (msg) => {
          showToast(msg, 'slate');
          setCallSession((prev) => (prev ? { ...prev, error: msg } : null));
        },
      });
    } catch (err) {
      callCtrlRef.current?.cleanup();
      callCtrlRef.current = null;
      void stopCallAudio();
      void setKeepScreenOn(false);
      setLocalStream(null);
      const errName = (err as Error)?.name || '';
      const friendly =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'Microphone/Camera permission denied — allow it in Android App Settings.'
          : formatFirebaseError(err);
      showToast(friendly, 'gold');
      setCallSession((prev) => (prev ? { ...prev, error: friendly, status: 'ended' } : null));
    }
  }, [incomingCall, currentUser, showToast]);

  const declineCall = useCallback(async () => {
    if (!incomingCall) return;
    const id = incomingCall.callId;
    setIncomingCall(null);
    void stopNativeRingtone();
    stopRingtoneRef.current?.();
    await declineIncomingCall(id);
  }, [incomingCall]);

  const endCall = useCallback(async () => {
    const cur = callSessionRef.current;
    void stopNativeRingback();
    void stopNativeRingtone();
    stopRingbackRef.current?.();
    stopRingbackRef.current = null;
    stopHoldChimeRef.current?.();
    stopHoldChimeRef.current = null;
    void stopCallAudio();
    void setKeepScreenOn(false);
    const ctrl = callCtrlRef.current;
    callCtrlRef.current = null;
    if (cur && cur.direction === 'outgoing' && (cur.status === 'calling' || cur.status === 'ringing')) {
      void sendPushNotification({
        targetUid: cur.peerId,
        type: 'call_cancel',
        title: 'Call canceled',
        body: 'Caller hung up',
        data: { callId: cur.callId },
      });
    }
    if (ctrl) await ctrl.hangUp('ended');
    setCallSession(null);
    setLocalStream(null);
    setRemoteStream(null);
    setCallStats(null);
    setCallMinimized(false);
    setLastCallReaction(null);
    showToast('Call ended', 'slate');
  }, [showToast]);

  const toggleCallMute = useCallback(() => {
    setCallSession((prev) => {
      if (!prev) return null;
      const nextMuted = !prev.muted;
      callCtrlRef.current?.toggleMute(nextMuted);
      return { ...prev, muted: nextMuted };
    });
  }, []);

  const toggleCallCamera = useCallback(() => {
    setCallSession((prev) => {
      if (!prev) return null;
      const nextOff = !prev.cameraOff;
      callCtrlRef.current?.toggleCamera(nextOff);
      return { ...prev, cameraOff: nextOff };
    });
  }, []);

  const flipCallCamera = useCallback(async () => {
    if (!callSession || !callCtrlRef.current) return;
    const nextFront = !callSession.frontCamera;
    try {
      await callCtrlRef.current.flipCamera(nextFront);
      setCallSession((prev) => (prev ? { ...prev, frontCamera: nextFront } : null));
    } catch {
      showToast('Could not switch camera', 'slate');
    }
  }, [callSession, showToast]);

  const toggleHold = useCallback(async () => {
    if (!callSession || !currentUser || !callCtrlRef.current) return;
    const nextHold = callSession.holdBy === currentUser.id ? null : currentUser.id;
    await callCtrlRef.current.setHoldBy(nextHold);
    setCallSession((prev) => (prev ? { ...prev, holdBy: nextHold } : null));
    showToast(nextHold ? 'Call placed on hold' : 'Call resumed', 'slate');
  }, [callSession, currentUser, showToast]);

  const setAudioRoute = useCallback(async (route: AudioRoute) => {
    const isVideo = callSessionRef.current?.type === 'video';
    const next = await setCallAudioRoute(route, isVideo);
    setAudioRoutes(next);
    setCallSession((prev) => (prev ? { ...prev, speakerOn: next.active === 'speaker' } : null));
  }, []);

  const toggleMirrorFront = useCallback(() => {
    setCallSession((prev) => (prev ? { ...prev, mirrorFront: !prev.mirrorFront } : null));
  }, []);

  const switchCallType = useCallback(
    async (nextType: CallType) => {
      const ctrl = callCtrlRef.current;
      const cur = callSessionRef.current;
      if (!ctrl || !cur || cur.type === nextType) return;
      if (nextType === 'audio') {
        ctrl.toggleCamera(true);
        void setKeepScreenOn(false);
        setCallSession((prev) => (prev ? { ...prev, type: 'audio', cameraOff: true } : null));
        showToast('Switched to voice-only', 'slate');
        return;
      }
      try {
        if (!ctrl.localStream?.getVideoTracks().length) {
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          });
          const track = camStream.getVideoTracks()[0];
          if (track && ctrl.localStream) {
            ctrl.localStream.addTrack(track);
            const sender = ctrl.pc.getSenders().find((s) => s.track?.kind === 'video');
            if (sender) await sender.replaceTrack(track);
            else ctrl.pc.addTrack(track, ctrl.localStream);
            setLocalStream(new MediaStream(ctrl.localStream.getTracks()));
          }
        } else {
          ctrl.toggleCamera(false);
        }
        void setKeepScreenOn(true);
        const audioState = await setCallAudioRoute('speaker', true);
        setAudioRoutes(audioState);
        setCallSession((prev) =>
          prev ? { ...prev, type: 'video', cameraOff: false, speakerOn: true } : null
        );
        showToast('Camera turned on');
      } catch {
        showToast('Could not enable camera', 'gold');
      }
    },
    [showToast]
  );

  const sendCallReaction = useCallback((emoji: string) => {
    callCtrlRef.current?.sendReaction(emoji);
    const id = `${Date.now()}-${Math.random()}`;
    setLastCallReaction({ id, emoji });
    window.setTimeout(() => {
      setLastCallReaction((prev) => (prev?.id === id ? null : prev));
    }, 2200);
    void hapticLight();
  }, []);

  const enterPip = useCallback(async () => {
    const ok = await enterAndroidPipMode();
    if (!ok) setCallMinimized(true);
  }, []);

  const sendMessageToCallPeer = useCallback(() => {
    const cur = callSessionRef.current;
    if (!cur) return;
    setCallSession(null);
    setLocalStream(null);
    setRemoteStream(null);
    setCallStats(null);
    setCallMinimized(false);
    setOverlayView('none');
    setActiveTabState('chats');
    setActiveChatId(cur.chatId);
  }, []);

  const callAgain = useCallback(() => {
    const info = lastCallPeerRef.current;
    if (!info) return;
    void startCall(info.peer, info.type, info.chatId);
  }, [startCall]);

  // Profile & Settings
  const updateSettings = useCallback(
    async (next: UserSettings) => {
      if (!db || !currentUser) return;
      setCurrentUser((prev) =>
        prev
          ? {
              ...prev,
              isPrivateProfile: next.privacy.isPrivateProfile,
              settings: next,
            }
          : prev
      );
      try {
        await updateDoc(doc(db, 'users', currentUser.id), {
          settings: next,
          isPrivateProfile: next.privacy.isPrivateProfile,
        });
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, showToast]
  );

  const updateProfileDetails: AppContextValue['updateProfileDetails'] = useCallback(
    async ({ name, username, bio, city, dob, photoUrl, removePhoto }) => {
      if (!db || !currentUser) return;
      const cleanName = name.trim();
      const cleanUsername = username.trim().toLowerCase();
      const oldUsername = currentUser.username.toLowerCase();
      const initial = cleanName.charAt(0).toUpperCase() || currentUser.initial;

      try {
        await runTransaction(db, async (tx) => {
          const userRef = doc(db!, 'users', currentUser.id);
          if (cleanUsername !== oldUsername) {
            const newHandleRef = doc(db!, 'usernames', cleanUsername);
            const oldHandleRef = doc(db!, 'usernames', oldUsername);
            const snap = await tx.get(newHandleRef);
            if (snap.exists() && snap.data()?.uid !== currentUser.id) {
              throw new Error(`@${cleanUsername} is already taken. Choose another handle.`);
            }
            tx.set(newHandleRef, { uid: currentUser.id, createdAt: Date.now() });
            tx.delete(oldHandleRef);
          }

          const payload: Record<string, unknown> = {
            name: cleanName,
            fullNameLower: cleanName.toLowerCase(),
            username: cleanUsername,
            usernameLower: cleanUsername,
            initial,
            bio: bio.trim().slice(0, 160),
            city: city.trim().slice(0, 60),
            dob: dob.trim(),
          };
          if (removePhoto) payload.photoUrl = '';
          else if (photoUrl !== undefined) payload.photoUrl = photoUrl;
          tx.update(userRef, payload);
        });
        showToast('Profile saved!');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
        throw err;
      }
    },
    [currentUser, showToast]
  );

  const blockUser = useCallback(
    async (uid: string) => {
      if (!db || !currentUser || uid === currentUser.id) return;
      try {
        await updateDoc(doc(db, 'users', currentUser.id), { blockedUserIds: arrayUnion(uid) });
        showToast('User blocked', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, showToast]
  );

  const unblockUser = useCallback(
    async (uid: string) => {
      if (!db || !currentUser) return;
      try {
        await updateDoc(doc(db, 'users', currentUser.id), { blockedUserIds: arrayRemove(uid) });
        showToast('User unblocked');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, showToast]
  );

  const clearLocalCache = useCallback(() => {
    try {
      const uid = currentUser?.id;
      if (uid) clearSwrCacheForUid(uid);
      if ('caches' in window) {
        void caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))));
      }
      showToast('Local cache cleared (still signed in)');
    } catch {
      showToast('Could not clear local cache', 'slate');
    }
  }, [currentUser?.id, showToast]);

  // Helper to send best-effort in-app mention/tag notifications
  const notifyUsers = useCallback(
    async (
      targetUids: string[],
      type: 'mention' | 'tag' | 'comment',
      postId: string | undefined,
      text: string
    ) => {
      if (!db || !currentUser) return;
      const unique = Array.from(new Set(targetUids)).filter((u) => u && u !== currentUser.id);
      await Promise.all(
        unique.map(async (toUid) => {
          await addDoc(collection(db!, 'users', toUid, 'notifications'), {
            type,
            fromUid: currentUser.id,
            fromUsername: currentUser.username,
            fromName: currentUser.name,
            ...(currentUser.photoUrl ? { fromPhotoUrl: currentUser.photoUrl } : {}),
            ...(postId ? { postId } : {}),
            text,
            read: false,
            createdAtMs: Date.now(),
          }).catch(() => {});
          void sendPushNotification({
            targetUid: toUid,
            type: 'social',
            title: type === 'tag' ? 'Tagged in a post' : type === 'comment' ? 'New comment' : 'New mention',
            body: text,
            data: { userId: currentUser.id, ...(postId ? { postId } : {}) },
          });
        })
      );
    },
    [currentUser]
  );

  // Feed & Co-Scroll Actions (with optimistic likes!)
  const createFeedPost: AppContextValue['createFeedPost'] = useCallback(
    async ({
      caption,
      mediaType,
      imageUrl,
      videoUrl,
      isTextOnly,
      aspectRatio,
      aspectMode,
      visibility,
      allowedUids,
      taggedUsers,
      location,
      suggestedBookTitle,
    }) => {
      if (!db || !currentUser) return;
      const now = Date.now();
      const safeTagged = taggedUsers ?? [];
      const taggedUids = Array.from(new Set(safeTagged.map((t) => t.uid)));
      try {
        const ref = await addDoc(collection(db, 'posts'), {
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
          ...(isTextOnly ? { isTextOnly: true } : {}),
          ...(aspectRatio ? { aspectRatio } : {}),
          aspectMode: aspectMode ?? 'original',
          caption: caption.trim(),
          hashtags: extractHashtags(caption),
          taggedUsers: safeTagged,
          taggedUids,
          ...(location?.trim() ? { location: location.trim() } : {}),
          visibility,
          allowedUids: visibility === 'specific' ? Array.from(new Set(allowedUids ?? [])) : [],
          likes: 0,
          likedBy: [],
          comments: [],
          suggestedShelf: myShelves[0]?.id ?? '',
          suggestedBookTitle: suggestedBookTitle?.trim() || caption.trim().slice(0, 14) || 'Saved',
          createdAtMs: now,
        });

        // Dispatch mention & tag notifications
        const mentionHandles = extractMentions(caption);
        const mentionedUids = rawUsers
          .filter((u) => mentionHandles.includes((u.usernameLower ?? u.username).toLowerCase()))
          .map((u) => u.id);
        if (mentionedUids.length > 0) {
          void notifyUsers(
            mentionedUids,
            'mention',
            ref.id,
            `@${currentUser.username} mentioned you in a ${mediaType}`
          );
        }
        if (taggedUids.length > 0) {
          void notifyUsers(
            taggedUids,
            'tag',
            ref.id,
            `@${currentUser.username} tagged you in a ${mediaType}`
          );
        }

        void hapticSuccess();
        showToast('Published!');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
        throw err;
      }
    },
    [currentUser, myShelves, rawUsers, notifyUsers, showToast]
  );

  const updateFeedPost: AppContextValue['updateFeedPost'] = useCallback(
    async (postId, patch) => {
      if (!db || !currentUser) return;
      const safeTagged = patch.taggedUsers ?? [];
      const taggedUids = Array.from(new Set(safeTagged.map((t) => t.uid)));
      try {
        await updateDoc(doc(db, 'posts', postId), {
          caption: patch.caption.trim(),
          hashtags: extractHashtags(patch.caption),
          visibility: patch.visibility,
          allowedUids:
            patch.visibility === 'specific' ? Array.from(new Set(patch.allowedUids ?? [])) : [],
          taggedUsers: safeTagged,
          taggedUids,
        });
        const mentionHandles = extractMentions(patch.caption);
        const mentionedUids = rawUsers
          .filter((u) => mentionHandles.includes((u.usernameLower ?? u.username).toLowerCase()))
          .map((u) => u.id);
        if (mentionedUids.length > 0) {
          void notifyUsers(
            mentionedUids,
            'mention',
            postId,
            `@${currentUser.username} mentioned you in a post`
          );
        }
        if (taggedUids.length > 0) {
          void notifyUsers(
            taggedUids,
            'tag',
            postId,
            `@${currentUser.username} tagged you in a post`
          );
        }
        showToast('Post updated');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
        throw err;
      }
    },
    [currentUser, rawUsers, notifyUsers, showToast]
  );

  const updatePostAudience = useCallback(
    async (postId: string, visibility: Visibility, allowedUids?: string[]) => {
      if (!db) return;
      try {
        await updateDoc(doc(db, 'posts', postId), {
          visibility,
          allowedUids: visibility === 'specific' ? Array.from(new Set(allowedUids ?? [])) : [],
        });
        showToast('Audience updated');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [showToast]
  );

  const deleteFeedPost = useCallback(
    async (postId: string) => {
      if (!db) return;
      try {
        await deleteDoc(doc(db, 'posts', postId));
        showToast('Post deleted', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [showToast]
  );

  const toggleLike = useCallback(
    async (postId: string) => {
      if (!db || !currentUser) return;
      const target = feedPosts.find((p) => p.id === postId);
      if (!target) return;
      void hapticLight();

      // Optimistic local toggle
      const patchArr = (list: FeedPost[]) =>
        list.map((p) => {
          if (p.id !== postId) return p;
          const nextLiked = !p.likedByMe;
          const nextLikedBy = nextLiked
            ? Array.from(new Set([...p.likedBy, currentUser.id]))
            : p.likedBy.filter((x) => x !== currentUser.id);
          return { ...p, likedByMe: nextLiked, likedBy: nextLikedBy, likes: nextLikedBy.length };
        });
      setPublicPosts(patchArr);
      setFriendPosts(patchArr);
      setSpecificPosts(patchArr);
      setMyPosts(patchArr);

      try {
        await updateDoc(doc(db, 'posts', postId), {
          likedBy: target.likedByMe ? arrayRemove(currentUser.id) : arrayUnion(currentUser.id),
        });
      } catch (err) {
        // Rollback on failure
        setPublicPosts(patchArr);
        setFriendPosts(patchArr);
        setSpecificPosts(patchArr);
        setMyPosts(patchArr);
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, feedPosts, showToast]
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
      try {
        await updateDoc(doc(db, 'posts', postId), { comments: arrayUnion(newComment) });
        const handles = extractMentions(text);
        const mentionedUids = rawUsers
          .filter((u) => handles.includes((u.usernameLower ?? u.username).toLowerCase()))
          .map((u) => u.id);
        if (mentionedUids.length > 0) {
          void notifyUsers(
            mentionedUids,
            'mention',
            postId,
            `@${currentUser.username} mentioned you in a comment`
          );
        }
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, rawUsers, notifyUsers, showToast]
  );

  const startPostSyncSession: AppContextValue['startPostSyncSession'] = useCallback(
    async ({ post, targetUserIds, duration }) => {
      if (!db || !currentUser || targetUserIds.length === 0) return;
      const uniqueMembers = Array.from(new Set([currentUser.id, ...targetUserIds]));
      const now = Date.now();
      try {
        await addDoc(collection(db, 'syncGroups'), {
          name: `Sync: ${post.suggestedBookTitle || post.caption.slice(0, 16)}`,
          handle: `@${post.authorUsername}`,
          ownerId: currentUser.id,
          memberIds: uniqueMembers,
          duration,
          permission: 'Co-Edit',
          paused: false,
          postId: post.id,
          updatedAt: `${uniqueMembers.length} people • ${duration}`,
          updatedAtMs: now,
          shelves: [
            {
              id: `sync-shelf-${now}`,
              name: 'Synced Post',
              plaqueSubtitle: duration,
              ownerId: currentUser.id,
              isShared: true,
              items: [
                {
                  id: `item-${post.id}`,
                  title: post.suggestedBookTitle || 'Synced',
                  fullTitle: post.caption,
                  mediaType: post.mediaType,
                  thumbnail: post.imageUrl,
                  spineColor: '#0EA5A4',
                  ribbonColor: '#FDE047',
                  authorUsername: post.authorUsername,
                  note: post.caption,
                  createdAt: 'Just now',
                  visibility: post.visibility,
                  sourcePostId: post.id,
                },
              ],
            },
          ],
        });

        if (duration === 'Live Co-Scroll') {
          await setDoc(
            doc(db, 'coscrollRooms', 'global'),
            {
              active: true,
              driverUid: currentUser.id,
              driverName: currentUser.name,
              postId: post.id,
              participantIds: arrayUnion(...uniqueMembers),
              updatedAtMs: now,
            },
            { merge: true }
          );
        }
        void hapticSuccess();
        showToast(
          duration === 'Live Co-Scroll'
            ? `Started Live Co-Scroll with ${targetUserIds.length} ${targetUserIds.length === 1 ? 'friend' : 'friends'}!`
            : `Synced for ${duration}!`
        );
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, showToast]
  );

  const takeCoScrollControl = useCallback(async () => {
    if (!db || !currentUser) return;
    const relinquishing = coScrollDoc.driverUid === currentUser.id;
    try {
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
    } catch (err) {
      showToast(formatFirebaseError(err), 'slate');
    }
  }, [currentUser, coScrollDoc.driverUid, showToast]);

  const toggleCoScrollVoice = useCallback(async () => {
    if (!db || !currentUser) return;
    try {
      await setDoc(
        doc(db, 'coscrollRooms', 'global'),
        {
          voiceOn: !coScrollDoc.voiceOn,
          participantIds: arrayUnion(currentUser.id),
          updatedAtMs: Date.now(),
        },
        { merge: true }
      );
    } catch (err) {
      showToast(formatFirebaseError(err), 'slate');
    }
  }, [currentUser, coScrollDoc.voiceOn, showToast]);

  const setCoScrollIndex = useCallback(
    async (idx: number) => {
      if (!db || !currentUser) return;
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
        ).catch(() => {});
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
      try {
        await setDoc(
          doc(db, 'coscrollRooms', 'global'),
          {
            liveMessages: [...coScrollDoc.liveMessages.slice(-3), msg],
            participantIds: arrayUnion(currentUser.id),
            updatedAtMs: Date.now(),
          },
          { merge: true }
        );
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, coScrollDoc.liveMessages, showToast]
  );

  // Friends & Requests
  const ensureDirectChat = useCallback(
    async (peerId: string) => {
      if (!db || !currentUser) return '';
      const chatId = deterministicPairId(currentUser.id, peerId);
      const existing = rawChats.find((c) => c.id === chatId);
      if (!existing) {
        const peer = rawUsers.find((u) => u.id === peerId);
        await setDoc(
          doc(db, 'chats', chatId),
          {
            isGroup: false,
            name: peer?.name ?? 'Friend',
            handle: peer ? `@${peer.username}` : '',
            initial: peer?.initial ?? 'F',
            avatarBg: peer?.avatarBg ?? '#E6F6F6',
            avatarInk: peer?.avatarInk ?? '#0B6362',
            memberIds: [currentUser.id, peerId].sort(),
            online: peer?.online ?? false,
            folder: 'Friends',
            previewText: 'End-to-end encrypted chat',
            previewType: 'text',
            updatedAtMs: Date.now(),
          },
          { merge: true }
        );
      }
      return chatId;
    },
    [currentUser, rawChats, rawUsers]
  );

  const sendFriendRequest = useCallback(
    async (toUser: UserProfile) => {
      if (!db || !currentUser || toUser.id === currentUser.id) return;
      const id = deterministicPairId(currentUser.id, toUser.id);
      const existing = friendRequests.find((r) => r.id === id);
      if (existing) {
        showToast(
          existing.status === 'accepted'
            ? `Already contacts with @${toUser.username}`
            : 'Request already pending',
          'slate'
        );
        return;
      }
      try {
        await setDoc(doc(db, 'friendRequests', id), {
          fromUid: currentUser.id,
          toUid: toUser.id,
          participants: [currentUser.id, toUser.id].sort(),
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
        void sendPushNotification({
          targetUid: toUser.id,
          type: 'social',
          title: 'New Contact Request',
          body: `${currentUser.name} (@${currentUser.username}) wants to connect`,
          data: { userId: currentUser.id },
        });
        showToast(`Request sent to @${toUser.username}`);
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, friendRequests, showToast]
  );

  const cancelFriendRequest = useCallback(
    async (toUserId: string) => {
      if (!db || !currentUser) return;
      try {
        await deleteDoc(doc(db, 'friendRequests', deterministicPairId(currentUser.id, toUserId)));
        showToast('Request canceled', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, showToast]
  );

  const acceptFriendRequest = useCallback(
    async (requestId: string) => {
      if (!db) return;
      const req = friendRequests.find((r) => r.id === requestId);
      try {
        await updateDoc(doc(db, 'friendRequests', requestId), { status: 'accepted' });
        if (req) {
          await ensureDirectChat(req.fromUid === currentUser?.id ? req.toUid : req.fromUid);
        }
        void hapticSuccess();
        showToast('Contact request accepted!');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [friendRequests, ensureDirectChat, currentUser?.id, showToast]
  );

  const declineFriendRequest = useCallback(
    async (requestId: string) => {
      if (!db) return;
      try {
        await deleteDoc(doc(db, 'friendRequests', requestId));
        showToast('Request declined', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [showToast]
  );

  const removeFriend = useCallback(
    async (userId: string) => {
      if (!db || !currentUser) return;
      try {
        await deleteDoc(doc(db, 'friendRequests', deterministicPairId(currentUser.id, userId)));
        showToast('Contact removed', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, showToast]
  );

  const openOrCreateDirectChat = useCallback(
    async (userId: string) => {
      if (!db || !currentUser) return;
      try {
        const chatId = await ensureDirectChat(userId);
        if (chatId) {
          setOverlayView('none');
          setActiveTab('chats');
          setActiveChatId(chatId);
        }
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, ensureDirectChat, setActiveTab, showToast]
  );

  const createGroupChat = useCallback(
    async (name: string, memberIds: string[]) => {
      if (!db || !currentUser || memberIds.length === 0) return;
      const allMembers = Array.from(new Set([currentUser.id, ...memberIds]));
      const handleBase = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'group';
      try {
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
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, setActiveTab, showToast]
  );

  // End-to-End Encrypted Send Message (NEVER writes plaintext text or attachments for 1-on-1 E2EE)
  const sendMessage = useCallback(
    async (
      chatId: string,
      text: string,
      imageUrl?: string,
      replyTo?: { id: string; senderName: string; text: string },
      extra?: {
        videoUrl?: string;
        fileAttachment?: ChatFileAttachment;
        voiceNote?: ChatVoiceNote;
      }
    ): Promise<boolean> => {
      if (!db || !currentUser) return false;
      const clean = text.trim();
      const videoUrl = extra?.videoUrl;
      const fileAttachment = extra?.fileAttachment;
      const voiceNote = extra?.voiceNote;
      if (!clean && !imageUrl && !videoUrl && !fileAttachment && !voiceNote) return false;
      const now = Date.now();
      const chat = rawChats.find((c) => c.id === chatId);
      const isDirect = chat ? !chat.isGroup : true;
      const peerId = isDirect
        ? (chat?.memberIds ?? chatId.split('_')).find((id) => id !== currentUser.id)
        : null;
      const peer = peerId ? rawUsers.find((u) => u.id === peerId) : null;

      void hapticLight();

      // Optimistic local message bubble
      const tempId = `opt_${now}`;
      const optMsg: ChatMessage = {
        id: tempId,
        senderId: currentUser.id,
        senderName: currentUser.name,
        text: clean,
        ...(imageUrl ? { imageUrl } : {}),
        ...(videoUrl ? { videoUrl } : {}),
        ...(fileAttachment ? { fileAttachment } : {}),
        ...(voiceNote ? { voiceNote } : {}),
        ...(replyTo ? { replyTo } : {}),
        timestamp: nowTimeLabel(),
        createdAtMs: now,
        status: 'sending',
        e2eeState: peer?.e2ee?.publicKeyJwk ? 'encrypted' : 'pending_peer_key',
      };
      setDecryptedActiveMessages((prev) => ({
        ...prev,
        [chatId]: [...(prev[chatId] ?? []), optMsg],
      }));

      const fallbackPreview =
        clean ||
        (voiceNote
          ? `🎤 Voice note (0:${String(voiceNote.durationSec).padStart(2, '0')})`
          : fileAttachment
            ? `📎 ${fileAttachment.name}`
            : videoUrl
              ? '🎥 Video'
              : imageUrl
                ? '📷 Photo'
                : 'New message');

      try {
        if (isDirect) {
          if (!peer?.e2ee?.publicKeyJwk || !e2eeIdentity) {
            showToast(
              `Waiting for @${peer?.username ?? 'contact'} to update Morsiv to enable end-to-end encryption`,
              'gold'
            );
            setDecryptedActiveMessages((prev) => ({
              ...prev,
              [chatId]: (prev[chatId] ?? []).filter((m) => m.id !== tempId),
            }));
            return false;
          }

          const encrypted: EncryptedPayload = await encryptChatPayload({
            chatId,
            senderId: currentUser.id,
            myIdentity: e2eeIdentity,
            peerE2ee: peer.e2ee,
            payload: {
              text: clean,
              ...(imageUrl ? { imageUrl } : {}),
              ...(videoUrl ? { videoUrl } : {}),
              ...(fileAttachment ? { fileAttachment } : {}),
              ...(voiceNote ? { voiceNote } : {}),
              ...(replyTo ? { replyTo } : {}),
              sentAt: now,
            },
          });

          await addDoc(collection(db, 'chats', chatId, 'messages'), {
            ...encrypted,
            senderName: currentUser.name,
            timestamp: nowTimeLabel(),
            createdAtMs: now,
            status: 'sent',
            deliveredTo: [],
            readBy: [currentUser.id],
          });

          await updateDoc(doc(db, 'chats', chatId), {
            lastMessageEncrypted: encrypted,
            lastMessageStatus: 'sent',
            lastMessageSenderId: currentUser.id,
            previewText: 'Encrypted message',
            previewType: 'text',
            isRead: false,
            updatedAtMs: now,
          });
        } else {
          // Group chat fallback
          await addDoc(collection(db, 'chats', chatId, 'messages'), {
            senderId: currentUser.id,
            senderName: currentUser.name,
            text: clean,
            ...(imageUrl ? { imageUrl } : {}),
            ...(videoUrl ? { videoUrl } : {}),
            ...(fileAttachment ? { fileAttachment } : {}),
            ...(voiceNote ? { voiceNote } : {}),
            ...(replyTo ? { replyTo } : {}),
            timestamp: nowTimeLabel(),
            createdAtMs: now,
            status: 'sent',
            deliveredTo: [],
            readBy: [currentUser.id],
          });
          await updateDoc(doc(db, 'chats', chatId), {
            lastMessageStatus: 'sent',
            lastMessageSenderId: currentUser.id,
            previewText: fallbackPreview,
            previewType: 'text',
            isRead: false,
            updatedAtMs: now,
          });
        }
        const otherRecipients = (chat?.memberIds ?? chatId.split('_')).filter(
          (id) => id && id !== currentUser.id
        );
        otherRecipients.forEach((targetUid) => {
          void sendPushNotification({
            targetUid,
            type: 'message',
            title: currentUser.name,
            body: isDirect ? 'New encrypted message' : fallbackPreview,
            data: { chatId, senderId: currentUser.id },
          });
        });
        return true;
      } catch (err) {
        setDecryptedActiveMessages((prev) => ({
          ...prev,
          [chatId]: (prev[chatId] ?? []).filter((m) => m.id !== tempId),
        }));
        showToast(formatFirebaseError(err), 'slate');
        return false;
      }
    },
    [currentUser, rawChats, rawUsers, e2eeIdentity, showToast]
  );

  // Unsend for everyone: COMPLETELY DELETE message doc (no "Message unsent" stub!)
  // and roll parent chat preview back to the previous remaining message (or empty string)
  const unsendMessage = useCallback(
    async (chatId: string, messageId: string) => {
      if (!db || !currentUser) return;
      try {
        await deleteDoc(doc(db, 'chats', chatId, 'messages', messageId));
        removeCachedMessage(currentUser.id, chatId, messageId);

        setRawActiveMessages((prev) => ({
          ...prev,
          [chatId]: (prev[chatId] ?? []).filter((m) => m.id !== messageId),
        }));
        setDecryptedActiveMessages((prev) => ({
          ...prev,
          [chatId]: (prev[chatId] ?? []).filter((m) => m.id !== messageId),
        }));

        const remaining = (rawActiveMessages[chatId] ?? [])
          .filter((m) => m.id !== messageId && !m.unsent)
          .sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));

        const prevLatest = remaining[remaining.length - 1];
        if (!prevLatest) {
          await updateDoc(doc(db, 'chats', chatId), {
            lastMessageEncrypted: null,
            lastMessageSenderId: '',
            lastMessageStatus: 'sent',
            previewText: '',
            updatedAtMs: Date.now(),
          });
        } else {
          const prevEncrypted =
            prevLatest.v === 1 && prevLatest.ciphertext && prevLatest.iv
              ? {
                  v: 1 as const,
                  ciphertext: prevLatest.ciphertext,
                  iv: prevLatest.iv,
                  senderId: prevLatest.senderId,
                  senderKeyFp: prevLatest.senderKeyFp ?? '',
                  recipientKeyFp: prevLatest.recipientKeyFp ?? '',
                  createdAt: prevLatest.createdAtMs ?? Date.now(),
                }
              : null;
          const prevText = prevLatest.text
            ? prevLatest.text
            : prevLatest.voiceNote
              ? `🎤 Voice note (0:${String(prevLatest.voiceNote.durationSec).padStart(2, '0')})`
              : prevLatest.fileAttachment
                ? `📎 ${prevLatest.fileAttachment.name}`
                : prevLatest.videoUrl
                  ? '🎥 Video'
                  : prevLatest.imageUrl
                    ? '📷 Photo'
                    : prevEncrypted
                      ? 'Encrypted message'
                      : '';
          await updateDoc(doc(db, 'chats', chatId), {
            lastMessageEncrypted: prevEncrypted,
            lastMessageSenderId: prevLatest.senderId,
            previewText: prevText,
            updatedAtMs: prevLatest.createdAtMs ?? Date.now(),
          });
        }
        showToast('Message unsent', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, rawActiveMessages, showToast]
  );

  const deleteMessageForMe = useCallback(
    async (chatId: string, messageId: string) => {
      if (!db || !currentUser) return;
      try {
        await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
          deletedFor: arrayUnion(currentUser.id),
        });
        removeCachedMessage(currentUser.id, chatId, messageId);
        showToast('Message removed for you', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, showToast]
  );

  const deleteChatForMe = useCallback(
    async (chatId: string) => {
      if (!db || !currentUser) return;
      try {
        await updateDoc(doc(db, 'chats', chatId), {
          memberIds: arrayRemove(currentUser.id),
        });
        if (activeChatId === chatId) setActiveChatId(null);
        showToast('Chat deleted for you', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, activeChatId, showToast]
  );

  const deleteChatCompletely = useCallback(
    async (chatId: string) => {
      if (!db || !currentUser) return;
      try {
        const msgSnap = await getDocs(collection(db, 'chats', chatId, 'messages'));
        const batch = writeBatch(db);
        msgSnap.docs.forEach((d) => batch.delete(d.ref));
        batch.delete(doc(db, 'chats', chatId));
        await batch.commit();
        if (activeChatId === chatId) setActiveChatId(null);
        showToast('Chat deleted completely', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, activeChatId, showToast]
  );

  const sendVoiceNote = useCallback(
    async (
      chatId: string,
      durationSec: number,
      url?: string,
      waveform?: number[],
      mimeType?: string
    ): Promise<boolean> => {
      const dur = Math.max(1, durationSec);
      const bars =
        waveform && waveform.length > 0
          ? waveform
          : Array.from({ length: 18 }, () => 22 + Math.floor(Math.random() * 68));
      return sendMessage(chatId, '', undefined, undefined, {
        voiceNote: {
          durationSec: dur,
          waveform: bars,
          ...(url ? { url } : {}),
          ...(mimeType ? { mimeType } : {}),
        },
      });
    },
    [sendMessage]
  );

  const shareCardToChat = useCallback(
    async (chatId: string, card: SharedLibraryCard) => {
      if (!db || !currentUser) return;
      const now = Date.now();
      try {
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
            card.kind === 'room'
              ? `Shared 3D room: ${card.title}`
              : card.kind === 'shelf'
              ? `Shared shelf: ${card.title}`
              : `Shared: ${card.title}`,
          previewType: 'shared_shelf',
          isRead: true,
          updatedAtMs: now,
        });
        showToast(`Sent "${card.title}" to chat`);
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, showToast]
  );

  // 3D Library Rooms CRUD
  const createRoom: AppContextValue['createRoom'] = useCallback(
    async ({ name, theme, visibility, allowedUids }) => {
      if (!currentUser) return null;
      try {
        const room = await createLibraryRoomDoc({
          ownerId: currentUser.id,
          name,
          theme,
          visibility,
          allowedUids,
          order: libraryRooms.length,
        });
        void hapticSuccess();
        showToast(`Created 3D room "${room.name}"`);
        return room;
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
        return null;
      }
    },
    [currentUser, libraryRooms.length, showToast]
  );

  const updateRoom: AppContextValue['updateRoom'] = useCallback(
    async (roomId, patch) => {
      if (!currentUser) return;
      try {
        await updateLibraryRoomDoc(currentUser.id, roomId, patch);
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, showToast]
  );

  const deleteRoom = useCallback(
    async (roomId: string) => {
      if (!currentUser) return;
      try {
        await deleteLibraryRoomDoc(currentUser.id, roomId);
        showToast('Room deleted', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, showToast]
  );

  const addShelfInRoom: AppContextValue['addShelfInRoom'] = useCallback(
    async (roomId, opts) => {
      const room = libraryRooms.find((r) => r.id === roomId);
      if (!room) return;
      try {
        await addShelfToRoom(room, opts);
        showToast(`Added "${opts.name}" shelf`);
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [libraryRooms, showToast]
  );

  const addItemInRoomShelf: AppContextValue['addItemInRoomShelf'] = useCallback(
    async (roomId, shelfId, item) => {
      const room = libraryRooms.find((r) => r.id === roomId);
      if (!room) return;
      try {
        await addItemToRoomShelf(room, shelfId, item);
        void hapticSuccess();
        showToast(`Added "${item.title}" to shelf`);
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [libraryRooms, showToast]
  );

  // Legacy 2D shelves & Sync Groups
  const createShelf = useCallback(
    async (name: string, plaqueSubtitle?: string) => {
      if (!db || !currentUser) return '';
      const now = Date.now();
      try {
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
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
        return '';
      }
    },
    [currentUser, showToast]
  );

  const renameShelf = useCallback(
    async (shelfId: string, newName: string) => {
      if (!db || !newName.trim()) return;
      const clean = newName.trim();
      try {
        const isMine = myShelves.some((s) => s.id === shelfId);
        if (isMine) {
          await updateDoc(doc(db, 'shelves', shelfId), { name: clean, updatedAt: Date.now() });
        } else {
          const group = syncGroups.find((g) => g.shelves.some((s) => s.id === shelfId));
          if (group) {
            await updateDoc(doc(db, 'syncGroups', group.id), {
              shelves: group.shelves.map((s) => (s.id === shelfId ? { ...s, name: clean } : s)),
              updatedAtMs: Date.now(),
            });
          }
        }
        showToast(`Renamed shelf to "${clean}"`);
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [myShelves, syncGroups, showToast]
  );

  const deleteShelf = useCallback(
    async (shelfId: string) => {
      if (!db) return;
      try {
        await deleteDoc(doc(db, 'shelves', shelfId));
        showToast('Shelf deleted', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [showToast]
  );

  const updateLibraryItem: AppContextValue['updateLibraryItem'] = useCallback(
    async (shelfId, itemId, patch, moveToShelfId) => {
      if (!db) return;
      try {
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
          } else {
            await updateDoc(doc(db, 'shelves', shelfId), {
              items: sourcePersonal.items.map((i) => (i.id === itemId ? updatedItem : i)),
              updatedAt: Date.now(),
            });
          }
          showToast('Item updated');
          return;
        }
        const group = syncGroups.find((g) => g.shelves.some((s) => s.id === shelfId));
        if (!group) return;
        await updateDoc(doc(db, 'syncGroups', group.id), {
          shelves: group.shelves.map((s) =>
            s.id === shelfId
              ? { ...s, items: s.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }
              : s
          ),
          updatedAtMs: Date.now(),
        });
        showToast('Synced item updated');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [myShelves, syncGroups, showToast]
  );

  const deleteLibraryItem = useCallback(
    async (shelfId: string, itemId: string) => {
      if (!db) return;
      try {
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
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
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

      try {
        if (target.kind === 'personal') {
          const shelf = myShelves.find((s) => s.id === target.shelfId);
          if (!shelf) return;
          await updateDoc(doc(db, 'shelves', target.shelfId), {
            items: [...shelf.items, newItem],
            updatedAt: Date.now(),
          });
          void hapticSuccess();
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
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, myShelves, syncGroups, openLibraries, showToast]
  );

  const createOrUpdateSyncGroup: AppContextValue['createOrUpdateSyncGroup'] = useCallback(
    async ({ name, memberIds, duration, permission }) => {
      if (!db || !currentUser) return '';
      const uniqueMembers = Array.from(new Set([currentUser.id, ...memberIds]));
      const handleBase = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'sync';
      const now = Date.now();
      try {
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
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
        return '';
      }
    },
    [currentUser, showToast]
  );

  const setSyncGroupDuration = useCallback(
    async (groupId: string, duration: SyncDuration) => {
      if (!db) return;
      const group = syncGroups.find((g) => g.id === groupId);
      if (!group) return;
      try {
        await updateDoc(doc(db, 'syncGroups', groupId), {
          duration,
          paused: false,
          updatedAt: `${group.memberIds.length} people • ${duration}`,
          updatedAtMs: Date.now(),
        });
        showToast(`Sync duration set to ${duration}`);
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [syncGroups, showToast]
  );

  const togglePauseSyncGroup = useCallback(
    async (groupId: string) => {
      if (!db) return;
      const group = syncGroups.find((g) => g.id === groupId);
      if (!group) return;
      try {
        await updateDoc(doc(db, 'syncGroups', groupId), {
          paused: !group.paused,
          updatedAtMs: Date.now(),
        });
        showToast(group.paused ? 'Sync resumed' : 'Sync paused', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [syncGroups, showToast]
  );

  const removeMemberFromSyncGroup = useCallback(
    async (groupId: string, memberId: string) => {
      if (!db || !currentUser || memberId === currentUser.id) return;
      const group = syncGroups.find((g) => g.id === groupId);
      if (!group) return;
      const nextMembers = group.memberIds.filter((id) => id !== memberId);
      try {
        await updateDoc(doc(db, 'syncGroups', groupId), {
          memberIds: nextMembers,
          updatedAt: `${nextMembers.length} people • ${group.duration}`,
          updatedAtMs: Date.now(),
        });
        showToast('Removed member from sync', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [currentUser, syncGroups, showToast]
  );

  const addMemberToSyncGroup = useCallback(
    async (groupId: string, memberId: string) => {
      if (!db) return;
      const group = syncGroups.find((g) => g.id === groupId);
      if (!group || group.memberIds.includes(memberId)) return;
      const nextMembers = [...group.memberIds, memberId];
      try {
        await updateDoc(doc(db, 'syncGroups', groupId), {
          memberIds: nextMembers,
          updatedAt: `${nextMembers.length} people • ${group.duration}`,
          updatedAtMs: Date.now(),
        });
        showToast('Added friend to sync');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [syncGroups, showToast]
  );

  const unsyncGroup = useCallback(
    async (groupId: string) => {
      if (!db) return;
      try {
        await deleteDoc(doc(db, 'syncGroups', groupId));
        showToast('Library unsynced', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [showToast]
  );

  const createOpenLibrary: AppContextValue['createOpenLibrary'] = useCallback(
    async ({ name, topic, description, mode, coverImage }) => {
      if (!db || !currentUser) return '';
      const now = Date.now();
      try {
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
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
        return '';
      }
    },
    [currentUser, showToast]
  );

  const approvePendingItem = useCallback(
    async (openLibId: string, itemId: string) => {
      if (!db) return;
      const lib = openLibraries.find((l) => l.id === openLibId);
      const found = lib?.pendingItems.find((i) => i.id === itemId);
      if (!lib || !found) return;
      try {
        await updateDoc(doc(db, 'openLibraries', openLibId), {
          pendingItems: lib.pendingItems.filter((i) => i.id !== itemId),
          items: [{ ...found, status: 'approved' }, ...lib.items],
          contributorsCount: lib.contributorsCount + 1,
        });
        showToast('Approved and published!');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [openLibraries, showToast]
  );

  const rejectPendingItem = useCallback(
    async (openLibId: string, itemId: string) => {
      if (!db) return;
      const lib = openLibraries.find((l) => l.id === openLibId);
      if (!lib) return;
      try {
        await updateDoc(doc(db, 'openLibraries', openLibId), {
          pendingItems: lib.pendingItems.filter((i) => i.id !== itemId),
        });
        showToast('Submission rejected', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [openLibraries, showToast]
  );

  const removeOpenLibraryItem = useCallback(
    async (openLibId: string, itemId: string) => {
      if (!db) return;
      const lib = openLibraries.find((l) => l.id === openLibId);
      if (!lib) return;
      try {
        await updateDoc(doc(db, 'openLibraries', openLibId), {
          items: lib.items.filter((i) => i.id !== itemId),
        });
        showToast('Item removed from Open Library', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [openLibraries, showToast]
  );

  const openSharedCard = useCallback(
    async (card: SharedLibraryCard) => {
      if (!db) return;
      try {
        if (card.kind === 'room' && card.ownerUid) {
          const snap = await getDoc(doc(db, 'users', card.ownerUid, 'libraryRooms', card.id));
          if (snap.exists()) {
            setSharedPreview({ room: { id: snap.id, ...(snap.data() as Omit<LibraryRoom, 'id'>) } });
          }
        } else if (card.kind === 'shelf') {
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
            setSharedPreview(item ? { shelf, item } : { shelf });
          }
        }
        setActiveChatId(null);
        setActiveTab('library');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
        setActiveChatId(null);
        setActiveTab('library');
      }
    },
    [setActiveTab, showToast]
  );

  const createStory: AppContextValue['createStory'] = useCallback(
    async ({ type, mediaUrl, aspectRatio, aspectMode, text, textOverlay, bgStyle, caption, visibility, allowedUids }) => {
      if (!db || !currentUser) return;
      const now = Date.now();
      const expiresAt = now + 24 * 60 * 60 * 1000;
      try {
        await addDoc(collection(db, 'stories'), {
          authorId: currentUser.id,
          authorName: currentUser.name,
          authorUsername: currentUser.username,
          authorInitial: currentUser.initial,
          authorAvatarBg: currentUser.avatarBg,
          authorAvatarInk: currentUser.avatarInk,
          ...(currentUser.photoUrl ? { authorAvatar: currentUser.photoUrl } : {}),
          type,
          ...(mediaUrl ? { mediaUrl } : {}),
          ...(aspectRatio ? { aspectRatio } : {}),
          aspectMode: aspectMode ?? 'original',
          ...(text ? { text } : {}),
          ...(textOverlay?.trim() ? { textOverlay: textOverlay.trim() } : {}),
          ...(bgStyle ? { bgStyle } : {}),
          ...(caption?.trim() ? { caption: caption.trim() } : {}),
          visibility,
          allowedUids: visibility === 'specific' ? Array.from(new Set(allowedUids ?? [])) : [],
          viewedBy: [],
          createdAt: now,
          expiresAt,
        });
        void hapticSuccess();
        showToast('Story posted for 24h!');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
        throw err;
      }
    },
    [currentUser, showToast]
  );

  const deleteStory = useCallback(
    async (storyId: string) => {
      if (!db) return;
      try {
        await deleteDoc(doc(db, 'stories', storyId));
        showToast('Story deleted', 'slate');
      } catch (err) {
        showToast(formatFirebaseError(err), 'slate');
      }
    },
    [showToast]
  );

  const markStoryViewed = useCallback(
    async (storyId: string) => {
      if (!db || !currentUser) return;
      try {
        await updateDoc(doc(db, 'stories', storyId), {
          viewedBy: arrayUnion(currentUser.id),
        });
      } catch {
        // Ignore non-fatal view receipt failures
      }
    },
    [currentUser]
  );

  const replyToStory = useCallback(
    async (story: Story, text: string) => {
      if (!db || !currentUser || !text.trim() || story.authorId === currentUser.id) return;
      const author = rawUsers.find((u) => u.id === story.authorId);
      const isPrivate = Boolean(
        author?.isPrivateProfile ?? author?.settings?.privacy?.isPrivateProfile
      );
      const isFriend = approvedFriendIds.has(story.authorId);
      if (isPrivate && !isFriend) {
        showToast(
          `@${story.authorUsername} has a private account — request to connect first.`,
          'gold'
        );
        return;
      }

      const chatId = deterministicPairId(currentUser.id, story.authorId);
      const chatRef = doc(db, 'chats', chatId);
      const snap = await getDoc(chatRef);
      if (!snap.exists()) {
        await setDoc(chatRef, {
          isGroup: false,
          name: story.authorName,
          handle: `@${story.authorUsername}`,
          initial: story.authorInitial,
          avatarBg: story.authorAvatarBg,
          avatarInk: story.authorAvatarInk,
          ...(story.authorAvatar ? { photoUrl: story.authorAvatar } : {}),
          memberIds: [currentUser.id, story.authorId],
          online: true,
          folder: 'Friends',
          previewText: 'Replied to story',
          previewType: 'text',
          isRead: true,
          updatedAtMs: Date.now(),
        });
      }
      const ok = await sendMessage(chatId, text.trim(), undefined, {
        id: story.id,
        senderName: `Replied to @${story.authorUsername}'s story`,
        text: story.caption || story.text || `${story.type.toUpperCase()} story`,
      });
      if (ok) {
        void hapticSuccess();
        showToast(`Sent reply to @${story.authorUsername}`);
      }
    },
    [currentUser, rawUsers, approvedFriendIds, sendMessage, showToast]
  );

  const clearSharedPreview = useCallback(() => setSharedPreview(null), []);

  return (
    <AppContext.Provider
      value={{
        state,
        authReady,
        isSyncing,
        dataHydrated,
        hasCachedSession,
        firebaseUser,
        needsEmailVerification,
        needsOnboarding,
        settings,
        refreshAuthVerification,
        completeOnboarding,
        signOut,
        deleteAccount,
        triggerRefresh,
        activeTab,
        setActiveTab,
        overlayView,
        setOverlayView,
        viewedUserId,
        openUserProfile,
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
        qrScannerOpen,
        setQrScannerOpen,
        storyViewerOpen,
        setStoryViewerOpen,
        createStory,
        deleteStory,
        markStoryViewed,
        replyToStory,
        e2eeIdentity,
        e2eeBackupModalOpen,
        e2eeBackupMode,
        openE2eeBackupModal,
        closeE2eeBackupModal,
        restoreE2eeWithPin,
        resetE2eeKeypair,
        toast,
        showToast,
        incomingCall,
        callSession,
        localStream,
        remoteStream,
        callStats,
        audioRoutes,
        callMinimized,
        setCallMinimized,
        lastCallReaction,
        startCall,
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
        updateSettings,
        updateProfileDetails,
        blockUser,
        unblockUser,
        clearLocalCache,
        createFeedPost,
        updateFeedPost,
        updatePostAudience,
        deleteFeedPost,
        toggleLike,
        addComment,
        startPostSyncSession,
        takeCoScrollControl,
        toggleCoScrollVoice,
        setCoScrollIndex,
        sendQuickOverlayMessage,
        pushBackHandler,
        consumeTopBackHandler,
        sendMessage,
        unsendMessage,
        deleteMessageForMe,
        deleteChatForMe,
        deleteChatCompletely,
        sendVoiceNote,
        shareCardToChat,
        openOrCreateDirectChat,
        createGroupChat,
        sendFriendRequest,
        cancelFriendRequest,
        acceptFriendRequest,
        declineFriendRequest,
        removeFriend,
        createRoom,
        updateRoom,
        deleteRoom,
        addShelfInRoom,
        addItemInRoomShelf,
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
