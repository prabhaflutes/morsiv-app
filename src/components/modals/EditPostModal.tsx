import React, { useEffect, useState } from 'react';
import { ChevronRight, Globe, Loader2, Lock, Tag, UserCheck, Users, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MentionInput } from '../MentionInput';
import { AudienceModal } from './AudienceModal';
import { TagPeopleModal } from './TagPeopleModal';
import type { FeedPost, TaggedUser, Visibility } from '../../types';

interface EditPostModalProps {
  post: FeedPost | null;
  onClose: () => void;
}

const AUD_LABEL: Record<Visibility, { label: string; icon: React.FC<{ className?: string }> }> = {
  public: { label: 'Public (Everyone)', icon: Globe },
  friends: { label: 'Friends Only', icon: Users },
  specific: { label: 'Specific People', icon: UserCheck },
  private: { label: 'Only Me', icon: Lock },
};

export const EditPostModal: React.FC<EditPostModalProps> = ({ post, onClose }) => {
  const { updateFeedPost } = useApp();
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [allowedUids, setAllowedUids] = useState<string[]>([]);
  const [taggedUsers, setTaggedUsers] = useState<TaggedUser[]>([]);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (post) {
      setCaption(post.caption);
      setVisibility(post.visibility);
      setAllowedUids(post.allowedUids ?? []);
      setTaggedUsers(post.taggedUsers ?? []);
    }
  }, [post]);

  if (!post) return null;

  const AudIcon = AUD_LABEL[visibility].icon;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim()) return;
    setSaving(true);
    try {
      await updateFeedPost(post.id, {
        caption: caption.trim(),
        visibility,
        allowedUids: visibility === 'specific' ? allowedUids : [],
        taggedUsers,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/55 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
        onClick={onClose}
      >
        <form
          onSubmit={handleSave}
          className="safe-bottom w-full max-w-md space-y-3 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl animate-slide-up dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#1F2937] dark:text-white">
              Edit {post.mediaType === 'reel' ? 'Reel' : 'Post'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <MentionInput
            multiline
            rows={3}
            required
            value={caption}
            onChange={setCaption}
            placeholder="Update caption (use @ to mention people)..."
            className="w-full resize-none rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0EA5A4] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />

          <button
            type="button"
            onClick={() => setTagOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-[#F4F5F7] px-3.5 py-2.5 text-xs font-bold text-[#1F2937] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <span className="inline-flex items-center gap-2">
              <Tag className="h-4 w-4 text-[#0EA5A4]" />
              Tag People
              {taggedUsers.length > 0 && ` (${taggedUsers.length})`}
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => setAudienceOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl border border-[#0EA5A4]/40 bg-[#E6F6F6] px-3.5 py-2.5 text-xs font-bold text-[#0B8786] dark:bg-teal-950/50 dark:text-teal-300"
          >
            <span className="inline-flex items-center gap-2">
              <AudIcon className="h-4 w-4" />
              Audience: {AUD_LABEL[visibility].label}
              {visibility === 'specific' && allowedUids.length > 0 && ` (${allowedUids.length})`}
            </span>
            <ChevronRight className="h-4 w-4 opacity-70" />
          </button>

          <button
            type="submit"
            disabled={saving || !caption.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0EA5A4] py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Changes
          </button>
        </form>
      </div>

      <TagPeopleModal
        open={tagOpen}
        onClose={() => setTagOpen(false)}
        initialTagged={taggedUsers}
        onSave={setTaggedUsers}
      />

      <AudienceModal
        open={audienceOpen}
        onClose={() => setAudienceOpen(false)}
        initialVisibility={visibility}
        initialAllowedUids={allowedUids}
        title="Post Audience"
        onSave={(v, a) => {
          setVisibility(v);
          setAllowedUids(a);
        }}
      />
    </>
  );
};
