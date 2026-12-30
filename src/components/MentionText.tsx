import React from 'react';
import { useApp } from '../context/AppContext';

interface MentionTextProps {
  text: string;
  className?: string;
  mentionClassName?: string;
}

/**
 * Renders text with clickable `@username` mentions that open `UserProfilePage`.
 */
export const MentionText: React.FC<MentionTextProps> = ({
  text,
  className = '',
  mentionClassName = 'font-bold text-[#0EA5A4] hover:underline',
}) => {
  const { state, openUserProfile, showToast } = useApp();
  const parts = text.split(/(@[a-zA-Z0-9_.]+)/g);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.startsWith('@') && part.length > 1) {
          const handle = part.slice(1).toLowerCase();
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const target = state.users.find(
                  (u) => (u.usernameLower ?? u.username.toLowerCase()) === handle
                );
                if (target) {
                  openUserProfile(target.id);
                } else if (state.currentUser?.username.toLowerCase() === handle) {
                  openUserProfile(state.currentUser.id);
                } else {
                  showToast(`@${handle} not found`, 'slate');
                }
              }}
              className={`inline ${mentionClassName}`}
            >
              {part}
            </button>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
};
