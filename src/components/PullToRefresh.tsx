import React, { useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { hapticLight } from '../utils/haptics';

interface PullToRefreshProps {
  onRefresh: () => void | Promise<void>;
  children: React.ReactNode;
  className?: string;
}

/** Lightweight touch pull-to-refresh container for mobile feeds and lists */
export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  children,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const [pullDist, setPullDist] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const THRESHOLD = 64;

  const onTouchStart = (e: React.TouchEvent) => {
    const el = containerRef.current;
    if (!el || refreshing) return;
    if (el.scrollTop <= 2) {
      startYRef.current = e.touches[0].clientY;
    } else {
      startYRef.current = null;
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null || refreshing) return;
    const el = containerRef.current;
    if (!el || el.scrollTop > 2) {
      startYRef.current = null;
      setPullDist(0);
      return;
    }
    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 0) {
      setPullDist(Math.min(92, delta * 0.5));
    }
  };

  const onTouchEnd = async () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    if (pullDist >= THRESHOLD && !refreshing) {
      setRefreshing(true);
      hapticLight();
      setPullDist(44);
      try {
        await onRefresh();
      } finally {
        window.setTimeout(() => {
          setRefreshing(false);
          setPullDist(0);
        }, 450);
      }
    } else {
      setPullDist(0);
    }
  };

  return (
    <div
      ref={containerRef}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      className={`relative overflow-y-auto overscroll-y-contain ${className}`}
    >
      {(pullDist > 0 || refreshing) && (
        <div
          className="pointer-events-none flex items-center justify-center overflow-hidden transition-all duration-150"
          style={{ height: `${pullDist}px` }}
        >
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#0EA5A4] shadow-sm dark:bg-slate-800">
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              style={!refreshing ? { transform: `rotate(${pullDist * 4}deg)` } : undefined}
            />
            {refreshing ? 'Refreshing...' : pullDist >= THRESHOLD ? 'Release to refresh' : 'Pull to refresh'}
          </div>
        </div>
      )}
      {children}
    </div>
  );
};
