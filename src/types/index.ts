export type MediaType = 'reel' | 'post' | 'story';
export type Visibility = 'public' | 'private';
export type SyncDuration = '24 Hours' | '7 Days' | 'Always';
export type SyncPermission = 'View Only' | 'Co-Edit';
export type OpenLibraryMode = 'approval_required' | 'open_for_all';
export type NavTab = 'chats' | 'feed' | 'library' | 'search';
export type LibraryViewMode = 'simple' | 'room';
export type LibraryScope = 'mine' | 'synced' | 'open';
export type ChatFolder = 'All' | 'Friends' | 'Groups' | 'Calls' | 'Requests';

export interface UserProfile {
  id: string;
  name: string;
  username: string; // without '@'
  numericId: string; // 6-digit ID
  initial: string;
  avatarBg: string;
  avatarInk: string;
  online: boolean;
  bio: string;
  isFriend: boolean;
  isRequest?: boolean;
}

export interface LibraryItem {
  id: string;
  title: string; // spine / card title (editable)
  fullTitle?: string;
  mediaType: MediaType;
  thumbnail: string;
  spineColor: string;
  ribbonColor: string;
  authorUsername: string;
  note: string;
  duration?: string;
  createdAt: string;
  visibility: Visibility;
  sourcePostId?: string;
  status?: 'approved' | 'pending';
  submittedBy?: string;
}

export interface Shelf {
  id: string;
  name: string;
  plaqueSubtitle?: string;
  items: LibraryItem[];
  ownerId: string;
  isShared?: boolean;
}

export interface SyncGroup {
  id: string;
  name: string;
  handle: string;
  memberIds: string[]; // includes current user id 'me'
  duration: SyncDuration;
  permission: SyncPermission;
  paused: boolean;
  shelves: Shelf[];
  updatedAt: string;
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
}

export interface FeedComment {
  id: string;
  authorUsername: string;
  authorInitial: string;
  avatarBg: string;
  avatarInk: string;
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
  mediaType: MediaType;
  imageUrl: string;
  caption: string;
  location?: string;
  visibility: Visibility;
  likes: number;
  likedByMe: boolean;
  comments: FeedComment[];
  suggestedShelf: string;
  suggestedBookTitle: string;
  duration?: string;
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
  senderId: string; // 'me' or user id
  senderName: string;
  text?: string;
  timestamp: string;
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
  mode: 'voice' | 'video';
  memberCount: number;
  muted: boolean;
  speakerOn: boolean;
  cameraOff: boolean;
  frontCamera: boolean;
  startedAt: number;
}

export interface CoScrollState {
  active: boolean;
  driverName: string;
  driverIsMe: boolean;
  voiceOn: boolean;
  muted: boolean;
  activeIndex: number;
  participantIds: string[];
  liveMessages: Array<{ id: string; sender: string; text: string; color: string }>;
}

export interface AppState {
  currentUser: UserProfile;
  users: UserProfile[];
  myShelves: Shelf[];
  syncGroups: SyncGroup[];
  openLibraries: OpenLibrary[];
  feedPosts: FeedPost[];
  chats: ChatThread[];
  coScroll: CoScrollState;
}
