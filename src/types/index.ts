export type MediaType = 'reel' | 'post' | 'story';
export type Visibility = 'public' | 'friends' | 'specific' | 'private';
export type SyncDuration = '24 Hours' | '7 Days' | 'Always' | 'Live Co-Scroll';
export type SyncPermission = 'View Only' | 'Co-Edit';
export type OpenLibraryMode = 'approval_required' | 'open_for_all';
export type NavTab = 'chats' | 'feed' | 'library' | 'search' | 'profile';
export type LibraryViewMode = 'simple' | 'room';
export type LibraryScope = 'mine' | 'synced' | 'open';
export type ChatFolder = 'All' | 'Friends' | 'Groups' | 'Calls' | 'Requests';
export type AppViewOverlay = 'none' | 'profile' | 'editProfile' | 'settings' | 'userProfile';
export type WhoCanFindMe = 'everyone' | 'friends' | 'id_only';
export type RequestPermission = 'everyone' | 'nobody';
export type CoScrollInvitePermission = 'everyone' | 'friends' | 'nobody';
export type ThemePreference = 'light' | 'dark' | 'system';
export type TextSizePreference = 'small' | 'default' | 'large';

export type RoomTheme = 'warm-wood' | 'daylight-minimal' | 'cozy-slate' | 'botanical-cream';
export type ShelfWall = 'back' | 'left' | 'right' | 'center';
export type WoodStyle = 'oak' | 'walnut' | 'white-matte' | 'teal-accent';
export type FloorMaterial = 'oak-plank' | 'light-stone' | 'warm-terrazzo' | 'slate-tile';

export interface UserE2eePublic {
  publicKeyJwk: JsonWebKey;
  keyFingerprint: string;
  keyVersion: number;
  updatedAt: number;
}

export interface E2eeBackupVaultDoc {
  wrappedPrivateKey: string;
  salt: string;
  iv: string;
  publicKeyJwk: JsonWebKey;
  keyFingerprint: string;
  keyVersion: number;
  updatedAt: number;
}

export interface EncryptedPayload {
  v: 1;
  ciphertext: string;
  iv: string;
  senderId: string;
  senderKeyFp: string;
  recipientKeyFp: string;
  createdAt: number;
}

export interface UserSettings {
  privacy: {
    isPrivateProfile: boolean; // default false = Public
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
    defaultSyncDuration: '24 Hours' | '7 Days' | 'Always';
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
    isPrivateProfile: false,
    whoCanFindMe: 'everyone',
    friendRequests: 'everyone',
    coScrollInvites: 'friends',
    onlineStatus: true,
    readReceipts: true,
    showAge: false,
    defaultPostVisibility: 'public',
  },
  library: {
    defaultView: 'room',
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
 * CRITICAL PRIVACY RULE: Never store email, phoneNumber, or E2EE private keys here.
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
  isOnline?: boolean;
  lastSeen?: unknown;
  lastSeenMs?: number;
  bio: string;
  dob?: string;
  city?: string;
  isPrivateProfile?: boolean; // mirrored top-level for fast reads in rules & search
  blockedUserIds?: string[];
  settings?: UserSettings;
  e2ee?: UserE2eePublic;
  friendIds?: string[];
  hasPushEnabled?: boolean;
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
  title: string;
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

export interface RoomShelf {
  id: string;
  name: string;
  wall: ShelfWall;
  position: { x: number; y: number; z: number };
  width: number;
  rows: number; // 2–5
  woodStyle: WoodStyle;
  items: LibraryItem[];
}

export interface LibraryRoom {
  id: string;
  ownerId: string;
  name: string;
  theme: RoomTheme;
  wallColor: string;
  floorMaterial: FloorMaterial;
  visibility: Visibility;
  allowedUids: string[];
  order: number;
  shelves: RoomShelf[];
  createdAt: number;
  updatedAt: number;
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
  postId?: string;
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

export interface TaggedUser {
  uid: string;
  username: string;
  name: string;
  initial: string;
  avatarBg: string;
  avatarInk: string;
  photoUrl?: string;
}

export interface AppNotification {
  id: string;
  type: 'mention' | 'tag' | 'comment' | 'like' | 'request';
  fromUid: string;
  fromUsername: string;
  fromName: string;
  fromPhotoUrl?: string;
  postId?: string;
  text: string;
  read: boolean;
  createdAtMs: number;
}

export type AspectMode = 'original' | '1:1' | '4:5' | '16:9';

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
  isTextOnly?: boolean;
  aspectRatio?: number;
  aspectMode?: AspectMode;
  caption: string;
  location?: string;
  hashtags?: string[];
  taggedUsers?: TaggedUser[];
  taggedUids?: string[];
  visibility: Visibility;
  allowedUids?: string[];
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
  kind: 'book' | 'shelf' | 'room';
  id: string;
  title: string;
  subtitle: string;
  mediaType?: MediaType;
  thumbnail: string;
  itemCount?: number;
  shelfId?: string;
  roomId?: string;
  ownerUid?: string;
  ownerLabel: string;
}

export interface ChatFileAttachment {
  url: string;
  name: string;
  size: number;
  mimeType: string;
}

export interface ChatVoiceNote {
  durationSec: number;
  waveform: number[];
  url?: string;
  mimeType?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text?: string;
  imageUrl?: string;
  videoUrl?: string;
  fileAttachment?: ChatFileAttachment;
  replyTo?: { id: string; senderName: string; text: string };
  timestamp: string;
  createdAtMs?: number;
  status: 'sending' | 'sent' | 'read' | 'failed';
  deliveredTo?: string[];
  readBy?: string[];
  e2eeState?: 'encrypted' | 'legacy' | 'undecryptable' | 'pending_peer_key';
  unsent?: boolean;
  deletedFor?: string[];
  v?: number;
  ciphertext?: string;
  iv?: string;
  senderKeyFp?: string;
  recipientKeyFp?: string;
  voiceNote?: ChatVoiceNote;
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
  lastMessageEncrypted?: EncryptedPayload | null;
  lastMessageStatus?: 'sent' | 'delivered' | 'read';
  lastMessageSenderId?: string;
  previewType: 'text' | 'shared_shelf' | 'missed_video' | 'missed_voice' | 'synced' | 'request';
  previewMeta?: string;
  isRead?: boolean;
  coScrolling?: boolean;
  activeCallCount?: number;
  syncedLabel?: string;
  updatedAtMs?: number;
  messages: ChatMessage[];
}

export type CallType = 'audio' | 'video';
export type CallStatus =
  | 'calling'
  | 'ringing'
  | 'answered'
  | 'connected'
  | 'ended'
  | 'declined'
  | 'busy'
  | 'missed'
  | 'offline';

export type AudioRoute = 'earpiece' | 'speaker' | 'headset' | 'bluetooth';

export interface CallStats {
  rttMs: number | null;
  packetLossPct: number;
  bars: 0 | 1 | 2 | 3;
}

export interface CallDoc {
  callId: string;
  chatId: string;
  type: CallType;
  callerId: string;
  callerName: string;
  callerHandle?: string | null;
  callerAvatar?: string | null;
  calleeId: string;
  calleeName: string;
  calleeHandle?: string | null;
  calleeAvatar?: string | null;
  status: CallStatus;
  calleeAckAt?: unknown;
  holdBy?: string | null;
  offer?: RTCSessionDescriptionInit | null;
  answer?: RTCSessionDescriptionInit | null;
  createdAt: number;
  endedAt?: number | null;
}

export interface CallSession {
  callId: string;
  chatId: string;
  direction: 'outgoing' | 'incoming';
  type: CallType;
  status: CallStatus;
  peerId: string;
  peerName: string;
  peerHandle: string;
  peerAvatar?: string;
  peerInitial: string;
  peerAvatarBg: string;
  peerAvatarInk: string;
  muted: boolean;
  cameraOff: boolean;
  frontCamera: boolean;
  mirrorFront: boolean;
  speakerOn: boolean;
  holdBy: string | null;
  startedAt: number;
  connectedAt?: number;
  error?: string | null;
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
  postId?: string | null;
  participantIds: string[];
  liveMessages: LiveOverlayMessage[];
}

export interface DeepLinkTarget {
  kind: 'shelf' | 'book' | 'room' | 'user';
  id: string;
  shelfId?: string;
  ownerUid?: string;
}

export interface Story {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorInitial: string;
  authorAvatarBg: string;
  authorAvatarInk: string;
  authorAvatar?: string;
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
  viewedBy: string[];
  createdAt: number;
  expiresAt: number;
}

export interface AppState {
  currentUser: UserProfile | null;
  users: UserProfile[];
  friendRequests: FriendRequest[];
  myShelves: Shelf[];
  libraryRooms: LibraryRoom[];
  syncGroups: SyncGroup[];
  openLibraries: OpenLibrary[];
  feedPosts: FeedPost[];
  stories: Story[];
  chats: ChatThread[];
  coScroll: CoScrollState;
}
