import React from 'react';
import { Circle, Image as ImageIcon, Play } from 'lucide-react';
import type { MediaType } from '../types';

export const MediaTypeIcon: React.FC<{
  type: MediaType;
  className?: string;
}> = ({ type, className = 'h-3.5 w-3.5' }) => {
  if (type === 'reel') return <Play className={className} />;
  if (type === 'post') return <ImageIcon className={className} />;
  return <Circle className={className} />;
};

export const mediaTypeLabel = (type: MediaType): string => {
  if (type === 'reel') return 'Reel';
  if (type === 'post') return 'Post';
  return 'Story';
};
