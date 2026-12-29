import React, { useEffect } from 'react';
import { APP_NAME } from './config/brand';
import { AppProvider, useApp } from './context/AppContext';
import { BottomNav } from './components/BottomNav';
import { CallOverlay } from './components/modals/CallOverlay';
import { ChatsPage } from './pages/ChatsPage';
import { ChatRoom } from './pages/ChatRoom';
import { FeedPage } from './pages/FeedPage';
import { LibraryPage } from './pages/LibraryPage';
import { SearchPage } from './pages/SearchPage';

const AppShell: React.FC = () => {
  const { activeTab, setActiveTab, activeChatId, toast } = useApp();

  useEffect(() => {
    document.title = APP_NAME;
  }, []);

  return (
    <div className="flex min-h-[100dvh] w-full justify-center bg-[#E8ECEE] sm:py-3">
      {/* Mobile-first shell (`max-w-md mx-auto` on desktop, full-screen on mobile) */}
      <div
        className={`relative flex w-full max-w-md flex-col overflow-hidden bg-white shadow-[0_20px_60px_-20px_rgba(31,41,55,0.22)] sm:rounded-[38px] sm:border sm:border-slate-200/80 ${
          activeTab === 'feed' ? 'h-[100dvh] sm:h-[calc(100dvh-24px)]' : 'min-h-[100dvh] sm:min-h-[calc(100dvh-24px)]'
        }`}
      >
        <main className={`flex-1 ${activeTab === 'feed' ? 'h-full overflow-hidden' : 'overflow-y-auto no-scrollbar'}`}>
          {activeTab === 'chats' && <ChatsPage />}
          {activeTab === 'feed' && <FeedPage />}
          {activeTab === 'library' && <LibraryPage />}
          {activeTab === 'search' && <SearchPage />}
        </main>

        {/* Active Chat Room overlays Chats tab */}
        {activeChatId && <ChatRoom />}

        {/* Fixed 4-tab Bottom Navigation Bar */}
        {!activeChatId && (
          <BottomNav
            activeTab={activeTab}
            onSelect={(t) => setActiveTab(t)}
            overlay={activeTab === 'feed'}
          />
        )}

        {/* Active Call Overlay */}
        <CallOverlay />

        {/* Subtle Floating Toast */}
        {toast && (
          <div
            className={`pointer-events-none fixed right-0 left-0 z-[60] mx-auto flex max-w-md justify-center px-4 animate-slide-up ${
              activeTab === 'feed' ? 'top-[80px]' : 'top-5'
            }`}
          >
            <div
              className={`rounded-full px-4 py-2 text-xs font-bold text-white shadow-lg backdrop-blur-md ${
                toast.tone === 'gold'
                  ? 'bg-[#B4821E]/95'
                  : toast.tone === 'slate'
                  ? 'bg-[#334155]/95'
                  : 'bg-[#0EA5A4]/95'
              }`}
            >
              {toast.message}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

export default App;
