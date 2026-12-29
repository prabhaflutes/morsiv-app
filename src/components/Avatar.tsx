import React from 'react';

interface AvatarProps {
  initial: string;
  bg: string;
  ink: string;
  photoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  online?: boolean;
  ring?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-12 w-12 text-base',
  lg: 'h-16 w-16 text-xl',
};

const DOT_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-2 w-2 border',
  sm: 'h-2.5 w-2.5 border-[1.5px]',
  md: 'h-3 w-3 border-2',
  lg: 'h-3.5 w-3.5 border-2',
};

export const Avatar: React.FC<AvatarProps> = ({
  initial,
  bg,
  ink,
  photoUrl,
  size = 'md',
  online,
  ring,
  className = '',
}) => (
  <div className={`relative shrink-0 ${className}`}>
    {photoUrl ? (
      <img
        src={photoUrl}
        alt={initial}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover select-none ${
          ring ? 'ring-2 ring-white' : ''
        }`}
      />
    ) : (
      <div
        className={`${SIZE_CLASSES[size]} flex items-center justify-center rounded-full font-bold select-none ${
          ring ? 'ring-2 ring-white' : ''
        }`}
        style={{ backgroundColor: bg, color: ink }}
      >
        {initial}
      </div>
    )}
    {online && (
      <span
        className={`absolute right-0 bottom-0 rounded-full border-white bg-emerald-500 ${DOT_CLASSES[size]}`}
      />
    )}
  </div>
);
