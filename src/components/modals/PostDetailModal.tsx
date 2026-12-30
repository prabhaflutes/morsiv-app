import React, { useState } from 'react';
import {
  Edit3,
  Globe,
  Library,
  Lock,
  MoreVertical,
  RefreshCw,
  Tag,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../Avatar';
import { SafeImage } from '../SafeImage';
import { MentionText } from '../MentionText';
import { EditPostModal } from './EditPostModal';
import { SyncTargetSheet } from './SyncTargetSheet';
import { SaveToLibraryModal } from './SaveToLibraryModal';
import type { FeedPost, Visibility } from '../../types';

interface PostDetailModalProps {
  post: FeedPost | null;
  onClose: () => void;
}

const VIS_ICON: Record<Visibility, React.FC<{ className?: string }>> = {
  public: Globe,
  friends: Users,
  specific: UserCheck,
  private: Lock,
};

export const PostDetailModal: React.FC<PostDetailModalProps> = ({ post, onClose }) => {
  const { state, deleteFeedPost, openUserProfile } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editTarget, setEditTarget] = useState<FeedPost | null>(null);
  const [syncTarget, setSyncTarget] = useState<FeedPost | null>(null);
  const [saveTarget, setSaveTarget] = useState<FeedPost | null>(null);

  if (!post) return null;

  const isMine = state.currentUser?.id === post.authorId;
  const VisIcon = VIS_ICON[post.visibility] ?? Globe;

  const handleDelete = async () => {
    await deleteFeedPost(post.id);
    setConfirmDelete(false);
    setMenuOpen(false);
    onClose();
  };

  return (
    <>
      <div className="safe-top safe-bottom fixed inset-0 z-[55] flex flex-col bg-slate-950 text-white animate-fade-in">
        {/* Header */}
        <header className="flex items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              openUserProfile(post.authorId);
            }}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <Avatar
              initial={post.authorInitial}
              bg={post.avatarBg}
              ink={post.avatarInk}
              photoUrl={post.authorPhotoUrl}
              size="sm"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">@{post.authorUsername}</p>
              <p className="inline-flex items-center gap-1 text-[10.5px] text-white/70 capitalize">
                <VisIcon className="h-3 w-3" />
                {post.visibility} • {post.mediaType}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15"
              aria-label="Post options"
            >
              <MoreVertical className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Media View */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
          {post.isTextOnly ? (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0EA5A4] to-[#0E7490] px-8 text-center">
              <p className="text-xl font-extrabold leading-relaxed text-white">
                <MentionText text={post.caption} mentionClassName="underline text-amber-200 font-bold" />
              </p>
            </div>
          ) : post.videoUrl ? (
            <video
              src={post.videoUrl}
              poster={post.imageUrl}
              controls
              autoPlay
              playsInline
              className="max-h-full w-full object-contain"
            />
          ) : (
            <SafeImage
              src={post.imageUrl}
              alt={post.caption}
              className="max-h-full w-full object-contain"
            />
          )}
        </div>

        {/* Footer Caption & Tagged Chips */}
        <div className="space-y-2 bg-slate-950 px-5 pt-3 pb-5">
          {!post.isTextOnly && (
            <p className="text-xs leading-relaxed text-white/90">
              <span className="mr-1.5 font-bold">@{post.authorUsername}</span>
              <MentionText text={post.caption} mentionClassName="font-bold text-teal-300" />
            </p>
          )}
          {post.taggedUsers && post.taggedUsers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {post.taggedUsers.map((t) => (
                <button
                  key={t.uid}
                  type="button"
                  onClick={() => {
                    onClose();
                    openUserProfile(t.uid);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10.5px] font-bold text-white"
                >
                  <Tag className="h-2.5 w-2.5 text-teal-300" />@{t.username}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ⋮ Menu */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-[65] flex items-end justify-center bg-black/55 backdrop-blur-xs"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="safe-bottom w-full max-w-md space-y-1.5 rounded-t-3xl bg-white p-4 shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            {isMine && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setEditTarget(post);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
              >
                <Edit3 className="h-4.5 w-4.5 text-[#0EA5A4]" />
                Edit {post.mediaType === 'reel' ? 'Reel' : 'Post'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setSyncTarget(post);
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-[#E6F6F6] px-4 py-3 text-sm font-bold text-[#0EA5A4] dark:bg-teal-950/60"
            >
              <RefreshCw className="h-4.5 w-4.5" />
              Sync / Watch Together
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setSaveTarget(post);
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
            >
              <Library className="h-4.5 w-4.5 text-[#0EA5A4]" />
              Add to Library
            </button>
            {isMine && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmDelete(true);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 dark:bg-rose-950/50 dark:text-rose-300"
              >
                <Trash2 className="h-4.5 w-4.5" />
                Delete {post.mediaType === 'reel' ? 'Reel' : 'Post'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="w-full py-2.5 text-center text-xs font-bold text-slate-500"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-5"
          onClick={() => setConfirmDelete(false)}
        >
          <div
            className="w-full max-w-xs rounded-3xl bg-white p-5 text-center shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-[#1F2937] dark:text-white">
              Delete this {post.mediaType}?
            </h3>
            <p className="mt-1.5 text-xs text-slate-500">This cannot be undone.</p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-2xl bg-[#F4F5F7] py-2.5 text-xs font-bold text-[#1F2937] dark:bg-slate-800 dark:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="flex-1 rounded-2xl bg-rose-600 py-2.5 text-xs font-bold text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <EditPostModal post={editTarget} onClose={() => setEditTarget(null)} />
      <SyncTargetSheet post={syncTarget} onClose={() => setSyncTarget(null)} />
      <SaveToLibraryModal post={saveTarget} onClose={() => setSaveTarget(null)} />
    </>
  );
};
