export type MediaType = 'reel' | 'post' | 'story';
export type Visibility = 'public' | 'private';
export type SyncDuration = '24 Hours' | '7 Days' | 'Always';
export type SyncPermission = 'View Only' | 'Co-Edit';
export type OpenLibraryMode = 'approval_required' | 'open_for_all';
export type NavTab = 'chats' | 'feed' | 'library' | 'search';
export type LibraryViewMode = 'simple' | 'room';
export type LibraryScope = 'mine' | 'synced' | 'open';
export type ChatFolder = 'All' | 'Friends' | 'Groups' | 'Calls' | 'Requests';
export type AppViewOverlay = 'none' | 'profile' | 'editProfile' | 'settings';
export type WhoCanFindMe = 'everyone' | 'friends' | 'id_only';
export type RequestPermission = 'everyone' | 'nobody';
export type CoScrollInvitePermission = 'everyone' | 'friends' | 'nobody';
export type ThemePreference = 'light' | 'dark' | 'system';
export type TextSizePreference = 'small' | 'default' | 'large';

export interface UserSettings {
  privacy: {
    whoCanFindMe: WhoCanFindMe;
    friendRequests: RequestPermission;
    coScrollInvites: CoScrollInvitePermission;
    onlineStatus: boolean;
    readReceipts: boolean;
    showAge: boolean; // default OFF
    defaultPostVisibility: Visibility;
  };
  library: {
    defaultView: LibraryViewMode;
    defaultSyncDuration: SyncDuration;
    privatePostShield: boolean; // default ON
  };
  notifications: {
    master: boolean;
    messages: boolean;
    friendRequests: boolean;
    librarySync: boolean;
    coScroll: boolean;
    soundsHaptics: boolean;
  };
  appearance: {
    theme: ThemePreference;
    textSize: TextSizePreference;
    enterSendsMessage: boolean;
    dataSaver: boolean;
  };
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  privacy: {
    whoCanFindMe: 'everyone',
    friendRequests: 'everyone',
    coScrollInvites: 'friends',
    onlineStatus: true,
    readReceipts: true,
    showAge: false,
    defaultPostVisibility: 'public',
  },
  library: {
    defaultView: 'simple',
    defaultSyncDuration: '7 Days',
    privatePostShield: true,
  },
  notifications: {
    master: true,
    messages: true,
    friendRequests: true,
    librarySync: true,
    coScroll: true,
    soundsHaptics: true,
  },
  appearance: {
    theme: 'light',
    textSize: 'default',
    enterSendsMessage: true,
    dataSaver: false,
  },
};

/**
 * Public user profile stored in `users/{uid}`.
 * CRITICAL PRIVACY RULE: Never store email or phoneNumber here.
 */
export interface UserProfile {
  id: string; // Firebase Auth uid
  name: string;
  fullNameLower?: string;
  username: string; // lowercase unique without '@'
  usernameLower?: string;
  numericId: string; // 6-digit ID
  initial: string;
  avatarBg: string;
  avatarInk: string;
  photoUrl?: string; // compressed data URL <= 70KB
  online: boolean;
  bio: string;
  dob?: string; // YYYY-MM-DD (private unless showAge is enabled)
  city?: string;
  blockedUserIds?: string[];
  settings?: UserSettings;
  friendIds?: string[];
  createdAt?: number;
  // Derived client-side
  isFriend?: boolean;
  hasPendingOutgoing?: boolean;
  hasPendingIncoming?: boolean;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  toUid: string;
  participants: string[];
  status: 'pending' | 'accepted' | 'declined';
  fromName: string;
  fromUsername: string;
  fromNumericId: string;
  fromInitial: string;
  fromAvatarBg: string;
  fromAvatarInk: string;
  fromPhotoUrl?: string;
  createdAt: number;
}

export interface LibraryItem {
  id: string;
  title: string; // spine / card title (editable)
  fullTitle?: string;
  mediaType: MediaType;
  thumbnail: string;
  videoUrl?: string;
  spineColor: string;
  ribbonColor: string;
  authorUsername: string;
  authorUid?: string;
  note: string;
  duration?: string;
  createdAt: string;
  visibility: Visibility;
  sourcePostId?: string;
  status?: 'approved' | 'pending';
  submittedBy?: string;
  submittedByUid?: string;
}

export interface Shelf {
  id: string;
  name: string;
  plaqueSubtitle?: string;
  items: LibraryItem[];
  ownerId: string;
  isShared?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface SyncGroup {
  id: string;
  name: string;
  handle: string;
  ownerId: string;
  memberIds: string[];
  duration: SyncDuration;
  permission: SyncPermission;
  paused: boolean;
  shelves: Shelf[];
  updatedAt: string;
  updatedAtMs?: number;
}

export interface OpenLibrary {
  id: string;
  name: string;
  topic: string;
  description: string;
  ownerId: string;
  ownerUsername: string;
  mode: OpenLibraryMode;
  coverImage: string;
  contributorsCount: number;
  items: LibraryItem[];
  pendingItems: LibraryItem[];
  createdAt: string;
  createdAtMs?: number;
}

export interface FeedComment {
  id: string;
  authorUid?: string;
  authorUsername: string;
  authorInitial: string;
  avatarBg: string;
  avatarInk: string;
  photoUrl?: string;
  text: string;
  timestamp: string;
}

export interface FeedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorInitial: string;
  avatarBg: string;
  avatarInk: string;
  authorPhotoUrl?: string;
  mediaType: MediaType;
  imageUrl: string;
  videoUrl?: string;
  caption: string;
  location?: string;
  visibility: Visibility;
  likes: number;
  likedBy: string[];
  likedByMe: boolean;
  comments: FeedComment[];
  suggestedShelf: string;
  suggestedBookTitle: string;
  duration?: string;
  createdAtMs?: number;
}

export interface SharedLibraryCard {
  kind: 'book' | 'shelf';
  id: string;
  title: string;
  subtitle: string;
  mediaType?: MediaType;
  thumbnail: string;
  itemCount?: number;
  shelfId?: string;
  ownerLabel: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text?: string;
  timestamp: string;
  createdAtMs?: number;
  status: 'sent' | 'read';
  voiceNote?: {
    durationSec: number;
    waveform: number[];
  };
  sharedCard?: SharedLibraryCard;
  isSystem?: boolean;
}

export interface ChatThread {
  id: string;
  isGroup: boolean;
  name: string;
  handle: string;
  initial: string;
  avatarBg: string;
  avatarInk: string;
  photoUrl?: string;
  memberIds: string[];
  online: boolean;
  folder: 'Friends' | 'Groups' | 'Requests';
  previewText: string;
  previewType: 'text' | 'shared_shelf' | 'missed_video' | 'missed_voice' | 'synced' | 'request';
  previewMeta?: string;
  isRead?: boolean;
  coScrolling?: boolean;
  activeCallCount?: number;
  syncedLabel?: string;
  updatedAtMs?: number;
  messages: ChatMessage[];
}

export interface CallSession {
  active: boolean;
  chatId?: string;
  participantName: string;
  participantHandle: string;
  initial: string;
  avatarBg: string;
  avatarInk: string;
  photoUrl?: string;
  mode: 'voice' | 'video';
  memberCount: number;
  muted: boolean;
  speakerOn: boolean;
  cameraOff: boolean;
  frontCamera: boolean;
  startedAt: number;
}

export interface LiveOverlayMessage {
  id: string;
  sender: string;
  senderUid?: string;
  text: string;
  color: string;
  createdAtMs: number;
}

export interface CoScrollState {
  roomId: string;
  active: boolean;
  driverUid: string | null;
  driverName: string;
  driverIsMe: boolean;
  voiceOn: boolean;
  muted: boolean;
  activeIndex: number;
  participantIds: string[];
  liveMessages: LiveOverlayMessage[];
}

export interface DeepLinkTarget {
  kind: 'shelf' | 'book';
  id: string;
  shelfId?: string;
}

export interface AppState {
  currentUser: UserProfile | null;
  users: UserProfile[];
  friendRequests: FriendRequest[];
  myShelves: Shelf[];
  syncGroups: SyncGroup[];
  openLibraries: OpenLibrary[];
  feedPosts: FeedPost[];
  chats: ChatThread[];
  coScroll: CoScrollState;
}
