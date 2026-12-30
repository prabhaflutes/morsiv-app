import React, { useEffect } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Loader2, RefreshCw } from 'lucide-react';
import { APP_NAME } from './config/brand';
import { AppProvider, useApp } from './context/AppContext';
import { isFirebaseConfigured } from './services/firebase';
import { BottomNav } from './components/BottomNav';
import { CallOverlay } from './components/modals/CallOverlay';
import { QrScannerModal } from './components/modals/QrScannerModal';
import { E2eeBackupModal } from './components/modals/E2eeBackupModal';
import { AuthPage } from './pages/AuthPage';
import { ChatsPage } from './pages/ChatsPage';
import { ChatRoom } from './pages/ChatRoom';
import { EditProfilePage } from './pages/EditProfilePage';
import { FeedPage } from './pages/FeedPage';
import { LibraryPage } from './pages/LibraryPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { ProfilePage } from './pages/ProfilePage';
import { SearchPage } from './pages/SearchPage';
import { SettingsPage } from './pages/SettingsPage';
import { UserProfilePage } from './pages/UserProfilePage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';

const AppShell: React.FC = () => {
  const {
    state,
    authReady,
    isSyncing,
    hasCachedSession,
    firebaseUser,
    needsEmailVerification,
    needsOnboarding,
    settings,
    refreshAuthVerification,
    completeOnboarding,
    signOut,
    activeTab,
    setActiveTab,
    overlayView,
    setOverlayView,
    activeChatId,
    setActiveChatId,
    qrScannerOpen,
    setQrScannerOpen,
    storyViewerOpen,
    setStoryViewerOpen,
    e2eeBackupModalOpen,
    closeE2eeBackupModal,
    incomingCall,
    callSession,
    callMinimized,
    setCallMinimized,
    declineCall,
    endCall,
    sharedPreview,
    clearSharedPreview,
    toast,
    showToast,
  } = useApp();

  useEffect(() => {
    document.title = APP_NAME;
    if (Capacitor.isNativePlatform()) {
      const dark =
        settings.appearance.theme === 'dark' ||
        (settings.appearance.theme === 'system' &&
          window.matchMedia?.('(prefers-color-scheme: dark)').matches);
      void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {});
      void StatusBar.setBackgroundColor({ color: dark ? '#0F172A' : '#FFFFFF' }).catch(() => {});
    }
  }, [settings.appearance.theme]);

  // Android hardware Back button handling: unwind overlays step-by-step before minimizing
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    void CapApp.addListener('backButton', ({ canGoBack }) => {
      if (storyViewerOpen) {
        setStoryViewerOpen(false);
        return;
      }
      if (qrScannerOpen) {
        setQrScannerOpen(false);
        return;
      }
      if (callSession && !callMinimized) {
        if (callSession.status === 'connected') {
          setCallMinimized(true);
        } else {
          void endCall();
        }
        return;
      }
      if (incomingCall) {
        void declineCall();
        return;
      }
      if (e2eeBackupModalOpen) {
        closeE2eeBackupModal();
        return;
      }
      if (sharedPreview) {
        clearSharedPreview();
        return;
      }
      if (overlayView === 'editProfile') {
        setOverlayView('profile');
        return;
      }
      if (overlayView === 'settings') {
        setOverlayView('profile');
        return;
      }
      if (overlayView === 'profile' || overlayView === 'userProfile') {
        setOverlayView('none');
        return;
      }
      if (activeChatId) {
        setActiveChatId(null);
        return;
      }
      if (activeTab !== 'chats') {
        setActiveTab('chats');
        return;
      }
      if (canGoBack) {
        window.history.back();
      } else {
        void CapApp.minimizeApp();
      }
    }).then((listener) => {
      handle = listener;
    });
    return () => {
      void handle?.remove();
    };
  }, [
    storyViewerOpen,
    setStoryViewerOpen,
    qrScannerOpen,
    setQrScannerOpen,
    callSession,
    callMinimized,
    setCallMinimized,
    incomingCall,
    declineCall,
    endCall,
    e2eeBackupModalOpen,
    closeE2eeBackupModal,
    sharedPreview,
    clearSharedPreview,
    overlayView,
    setOverlayView,
    activeChatId,
    setActiveChatId,
    activeTab,
    setActiveTab,
  ]);

  // Frame-0 Instant Boot: ONLY show loading spinner if there is NO cached session at all
  if (!authReady && !hasCachedSession) {
    return (
      <div className="safe-top safe-bottom flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#FBF8F3] text-[#1F2937] dark:bg-slate-950 dark:text-white">
        <Loader2 className="h-8 w-8 animate-spin text-[#0EA5A4]" />
        <p className="mt-3 text-xs font-semibold text-slate-500">Loading {APP_NAME}…</p>
      </div>
    );
  }

  const showCachedMainApp = Boolean(state.currentUser && (hasCachedSession || firebaseUser));

  return (
    <div className="flex min-h-[100dvh] w-full justify-center bg-[#E8ECEE] dark:bg-slate-950 sm:py-3">
      <div
        className={`relative flex w-full max-w-md flex-col overflow-hidden bg-white shadow-[0_20px_60px_-20px_rgba(31,41,55,0.22)] dark:bg-slate-950 sm:rounded-[38px] sm:border sm:border-slate-200/80 dark:sm:border-slate-800 ${
          activeTab === 'feed' && state.currentUser
            ? 'h-[100dvh] sm:h-[calc(100dvh-24px)]'
            : 'min-h-[100dvh] sm:min-h-[calc(100dvh-24px)]'
        }`}
      >
        {/* Subtle non-blocking top pill while silently syncing in background */}
        {isSyncing && state.currentUser && (
          <div className="pointer-events-none safe-top fixed inset-x-0 top-1.5 z-[55] mx-auto flex max-w-md justify-center">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm backdrop-blur-md">
              <RefreshCw className="h-2.5 w-2.5 animate-spin text-[#0EA5A4]" />
              Updating...
            </span>
          </div>
        )}

        {!showCachedMainApp && (!isFirebaseConfigured || (authReady && !firebaseUser)) ? (
          <AuthPage />
        ) : authReady && needsEmailVerification && firebaseUser ? (
          <VerifyEmailPage
            email={firebaseUser.email ?? ''}
            onVerified={refreshAuthVerification}
            onSignOut={signOut}
            onToast={showToast}
          />
        ) : authReady && (needsOnboarding || !state.currentUser) && firebaseUser ? (
          <OnboardingPage
            uid={firebaseUser.uid}
            suggestedName={firebaseUser.displayName ?? ''}
            onComplete={completeOnboarding}
            onSignOut={signOut}
          />
        ) : (
          <>
            <main
              className={`flex-1 ${
                activeTab === 'feed'
                  ? 'h-full overflow-hidden'
                  : 'safe-top overflow-y-auto no-scrollbar'
              }`}
            >
              {activeTab === 'chats' && <ChatsPage />}
              {activeTab === 'feed' && <FeedPage />}
              {activeTab === 'library' && <LibraryPage />}
              {activeTab === 'search' && <SearchPage />}
            </main>

            {activeChatId && <ChatRoom />}
            {overlayView === 'profile' && <ProfilePage />}
            {overlayView === 'userProfile' && <UserProfilePage />}
            {overlayView === 'editProfile' && <EditProfilePage />}
            {overlayView === 'settings' && <SettingsPage />}

            {!activeChatId && overlayView === 'none' && (
              <BottomNav
                activeTab={activeTab}
                onSelect={(t) => setActiveTab(t)}
                overlay={activeTab === 'feed'}
              />
            )}

            <CallOverlay />
            <QrScannerModal open={qrScannerOpen} onClose={() => setQrScannerOpen(false)} />
            <E2eeBackupModal />
          </>
        )}

        {/* Subtle Floating Toast */}
        {toast && (
          <div
            className={`pointer-events-none safe-top fixed right-0 left-0 z-[60] mx-auto flex max-w-md justify-center px-4 animate-slide-up ${
              activeTab === 'feed' && state.currentUser && overlayView === 'none'
                ? 'top-[58px]'
                : 'top-5'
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
