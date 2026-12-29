import React from 'react';
import { Compass, Library, MessageSquare, Search } from 'lucide-react';
import type { NavTab } from '../types';

interface BottomNavProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  overlay?: boolean;
}

const ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = [
  { id: 'chats', label: 'Chats', icon: MessageSquare },
  { id: 'feed', label: 'Feed', icon: Compass },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'search', label: 'Search', icon: Search },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelect, overlay }) => (
  <nav
    aria-label="Primary navigation"
    className={`pointer-events-none safe-bottom-nav fixed right-0 bottom-0 left-0 z-30 mx-auto max-w-md px-3 sm:pb-6 ${
      overlay ? '' : ''
    }`}
  >
    <div className="pointer-events-auto flex items-center justify-around rounded-[28px] border border-slate-200/70 bg-white/95 px-2 py-2 shadow-[0_10px_30px_-8px_rgba(31,41,55,0.18)] backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/95">
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            id={`nav-tab-${item.id}`}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`flex min-w-[68px] flex-col items-center justify-center gap-0.5 rounded-2xl px-3 py-1 transition-all ${
              active ? 'text-[#0EA5A4]' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.35 : 1.9} />
            <span className={`text-[11px] leading-tight ${active ? 'font-bold' : 'font-semibold'}`}>
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  </nav>
);
