import React, { useState } from 'react';
import { Send, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { FeedPost } from '../../types';
import { Avatar } from '../Avatar';
import { MentionInput } from '../MentionInput';
import { MentionText } from '../MentionText';

interface CommentDrawerProps {
  post: FeedPost | null;
  onClose: () => void;
}

export const CommentDrawer: React.FC<CommentDrawerProps> = ({ post, onClose }) => {
  const { addComment, openUserProfile } = useApp();
  const [text, setText] = useState('');

  if (!post) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void addComment(post.id, text);
    setText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        className="safe-bottom flex max-h-[72vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl animate-slide-up dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-[#1F2937] dark:text-white">
              Comments ({post.comments.length})
            </h2>
            <p className="text-[11px] text-slate-500">@{post.authorUsername}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {post.comments.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No comments yet — type @ to mention someone!
            </p>
          ) : (
            post.comments.map((c) => (
              <div key={c.id} className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (c.authorUid) {
                      onClose();
                      openUserProfile(c.authorUid);
                    }
                  }}
                  className="shrink-0 rounded-full"
                >
                  <Avatar
                    initial={c.authorInitial}
                    bg={c.avatarBg}
                    ink={c.avatarInk}
                    photoUrl={c.photoUrl}
                    size="xs"
                  />
                </button>
                <div className="flex-1 rounded-2xl bg-[#F4F5F7] px-3 py-2 dark:bg-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (c.authorUid) {
                          onClose();
                          openUserProfile(c.authorUid);
                        }
                      }}
                      className="text-xs font-bold text-[#1F2937] dark:text-white"
                    >
                      @{c.authorUsername}
                    </button>
                    <span className="text-[10px] text-slate-400">{c.timestamp}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-200">
                    <MentionText text={c.text} />
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800"
        >
          <MentionInput
            value={text}
            onChange={setText}
            popupPosition="top"
            placeholder="Write a comment... (@ to mention)"
            className="w-full rounded-full bg-[#F4F5F7] px-4 py-2.5 text-xs text-[#1F2937] outline-none focus:ring-2 focus:ring-[#0EA5A4]/30 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0EA5A4] text-white disabled:opacity-40"
            aria-label="Send comment"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
