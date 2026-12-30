import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CreateStoryModal } from './CreateStoryModal';
import { StoryViewerModal } from './StoryViewerModal';
import type { Story } from '../../types';

interface StoryGroup {
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorInitial: string;
  authorAvatarBg: string;
  authorAvatarInk: string;
  authorAvatar?: string;
  stories: Story[];
  hasUnseen: boolean;
  latestAt: number;
}

export const StoriesBar: React.FC = () => {
  const { state, setStoryViewerOpen } = useApp();
  const [createOpen, setCreateOpen] = useState(false);
  const [viewerAuthorId, setViewerAuthorId] = useState<string | null>(null);

  const me = state.currentUser;

  const { myGroup, otherGroups, orderedGroups } = useMemo(() => {
    if (!me) {
      return { myGroup: null as StoryGroup | null, otherGroups: [] as StoryGroup[], orderedGroups: [] as StoryGroup[] };
    }
    const now = Date.now();
    const map = new Map<string, StoryGroup>();
    state.stories
      .filter((s) => s.expiresAt > now)
      .forEach((s) => {
        const existing = map.get(s.authorId);
        const unseen = s.authorId !== me.id && !s.viewedBy.includes(me.id);
        if (existing) {
          existing.stories.push(s);
          existing.hasUnseen = existing.hasUnseen || unseen;
          existing.latestAt = Math.max(existing.latestAt, s.createdAt);
        } else {
          map.set(s.authorId, {
            authorId: s.authorId,
            authorName: s.authorName,
            authorUsername: s.authorUsername,
            authorInitial: s.authorInitial,
            authorAvatarBg: s.authorAvatarBg,
            authorAvatarInk: s.authorAvatarInk,
            authorAvatar: s.authorAvatar,
            stories: [s],
            hasUnseen: unseen,
            latestAt: s.createdAt,
          });
        }
      });

    map.forEach((g) => g.stories.sort((a, b) => a.createdAt - b.createdAt));

    const mine = map.get(me.id) ?? null;
    const others = Array.from(map.values())
      .filter((g) => g.authorId !== me.id)
      .sort((a, b) => {
        if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
        return b.latestAt - a.latestAt;
      });

    return {
      myGroup: mine,
      otherGroups: others,
      orderedGroups: mine ? [mine, ...others] : others,
    };
  }, [state.stories, me]);

  if (!me) return null;

  const openViewerFor = (authorId: string) => {
    setViewerAuthorId(authorId);
    setStoryViewerOpen(true);
  };

  const closeViewer = () => {
    setViewerAuthorId(null);
    setStoryViewerOpen(false);
  };

  return (
    <>
      <div className="flex items-start gap-3 overflow-x-auto px-4 pt-1 pb-3 no-scrollbar">
        {/* Always first: Your story */}
        <div className="flex w-[64px] shrink-0 flex-col items-center">
          <div className="relative">
            <button
              type="button"
              onClick={() => (myGroup ? openViewerFor(me.id) : setCreateOpen(true))}
              className={`flex h-[60px] w-[60px] items-center justify-center rounded-full p-[2px] transition active:scale-95 ${
                myGroup
                  ? 'bg-[#0D6E68] dark:bg-[#22A699]'
                  : 'bg-transparent'
              }`}
              aria-label={myGroup ? 'View your story' : 'Add your story'}
            >
              <div className="flex h-full w-full items-center justify-center rounded-full bg-white p-[2px] dark:bg-slate-950">
                <div
                  className="flex h-full w-full items-center justify-center overflow-hidden rounded-full text-sm font-extrabold"
                  style={{ backgroundColor: me.avatarBg, color: me.avatarInk }}
                >
                  {me.photoUrl ? (
                    <img src={me.photoUrl} alt={me.name} className="h-full w-full object-cover" />
                  ) : (
                    me.initial
                  )}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="absolute right-0 bottom-0 inline-flex h-[20px] w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#0D6E68] text-white shadow-xs transition active:scale-90 dark:border-slate-950 dark:bg-[#22A699]"
              aria-label="Create new story"
            >
              <Plus className="h-3 w-3" strokeWidth={3} />
            </button>
          </div>
          <span className="mt-1 w-full truncate text-center text-[11px] font-semibold text-[#1F2937] dark:text-slate-200">
            Your story
          </span>
        </div>

        {/* Active unexpired stories sorted unseen first */}
        {otherGroups.map((g) => (
          <button
            key={g.authorId}
            type="button"
            onClick={() => openViewerFor(g.authorId)}
            className="flex w-[64px] shrink-0 flex-col items-center transition active:scale-95"
          >
            <div
              className={`flex h-[60px] w-[60px] items-center justify-center rounded-full p-[2px] ${
                g.hasUnseen
                  ? 'bg-[#0D6E68] dark:bg-[#22A699]'
                  : 'bg-[#D6D3CB] dark:bg-[#2C2C32]'
              }`}
            >
              <div className="flex h-full w-full items-center justify-center rounded-full bg-white p-[2px] dark:bg-slate-950">
                <div
                  className="flex h-full w-full items-center justify-center overflow-hidden rounded-full text-sm font-extrabold"
                  style={{ backgroundColor: g.authorAvatarBg, color: g.authorAvatarInk }}
                >
                  {g.authorAvatar ? (
                    <img
                      src={g.authorAvatar}
                      alt={g.authorName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    g.authorInitial
                  )}
                </div>
              </div>
            </div>
            <span className="mt-1 w-full truncate text-center text-[11px] font-medium text-[#1F2937] dark:text-slate-200">
              {g.authorName.split(' ')[0] || g.authorUsername}
            </span>
          </button>
        ))}
      </div>

      <CreateStoryModal open={createOpen} onClose={() => setCreateOpen(false)} />

      {viewerAuthorId && (
        <StoryViewerModal
          groups={orderedGroups}
          initialAuthorId={viewerAuthorId}
          onClose={closeViewer}
        />
      )}
    </>
  );
};
