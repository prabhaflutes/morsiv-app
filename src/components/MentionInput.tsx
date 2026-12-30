import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Avatar } from './Avatar';

interface MentionInputProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  className?: string;
  required?: boolean;
  popupPosition?: 'top' | 'bottom';
}

/**
 * Text input / textarea with Instagram-style live `@` user mention autocomplete popup.
 */
export const MentionInput: React.FC<MentionInputProps> = ({
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 2,
  className = '',
  required,
  popupPosition = 'bottom',
}) => {
  const { state } = useApp();
  const [cursor, setCursor] = useState(value.length);
  const [focused, setFocused] = useState(false);

  const mentionMatch = useMemo(() => {
    const before = value.slice(0, cursor);
    const match = before.match(/(?:^|\s)@([a-zA-Z0-9_.]*)$/);
    return match ? match[1].toLowerCase() : null;
  }, [value, cursor]);

  const suggestions = useMemo(() => {
    if (!focused || mentionMatch === null) return [];
    const me = state.currentUser?.id;
    const blocked = new Set(state.currentUser?.blockedUserIds ?? []);
    return state.users
      .filter((u) => u.id !== me && !blocked.has(u.id))
      .filter(
        (u) =>
          !mentionMatch ||
          u.username.toLowerCase().includes(mentionMatch) ||
          u.name.toLowerCase().includes(mentionMatch)
      )
      .slice(0, 5);
  }, [focused, mentionMatch, state.currentUser, state.users]);

  const insertMention = (username: string) => {
    const before = value.slice(0, cursor);
    const after = value.slice(cursor);
    const replaced = before.replace(/@([a-zA-Z0-9_.]*)$/, `@${username} `);
    onChange(replaced + after);
    setCursor(replaced.length);
  };

  const sharedProps = {
    value,
    required,
    placeholder,
    onFocus: () => setFocused(true),
    onBlur: () => window.setTimeout(() => setFocused(false), 180),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onChange(e.target.value);
      setCursor(e.target.selectionStart ?? e.target.value.length);
    },
    onClick: (e: React.MouseEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const target = e.currentTarget;
      setCursor(target.selectionStart ?? target.value.length);
    },
    onKeyUp: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const target = e.currentTarget;
      setCursor(target.selectionStart ?? target.value.length);
    },
    className,
  };

  return (
    <div className="relative flex-1">
      {suggestions.length > 0 && (
        <div
          className={`absolute inset-x-0 z-40 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
            popupPosition === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {suggestions.map((u) => (
            <button
              key={u.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                insertMention(u.username);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition hover:bg-[#F4F5F7] dark:hover:bg-slate-800"
            >
              <Avatar
                initial={u.initial}
                bg={u.avatarBg}
                ink={u.avatarInk}
                photoUrl={u.photoUrl}
                size="xs"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[#1F2937] dark:text-white">
                  {u.name}
                </p>
                <p className="truncate text-[10.5px] text-[#0EA5A4]">@{u.username}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {multiline ? (
        <textarea rows={rows} {...sharedProps} />
      ) : (
        <input type="text" {...sharedProps} />
      )}
    </div>
  );
};
