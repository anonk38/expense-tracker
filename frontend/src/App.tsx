import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AdminContext, SCROLL_TOP_EVENT } from './context/AdminContext';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { BottomNav } from './components/layout/BottomNav';
import { LoginScreen } from './components/auth/LoginScreen';
import { api, ApiError, clearLocalCache } from './utils/api';
import { X, RefreshCw } from 'lucide-react';

import { HomeScreen } from './components/screens/HomeScreen';
import { AccountsScreen } from './components/screens/AccountsScreen';
import { AnalyticsScreen } from './components/screens/AnalyticsScreen';
import { PlannedScreen } from './components/screens/PlannedScreen';
import { DebtsScreen } from './components/screens/DebtsScreen';
import { HistoryScreen } from './components/screens/HistoryScreen';
import { SettingsScreen } from './components/screens/SettingsScreen';
import { AdminScreen } from './components/screens/AdminScreen';

import { AddExpenseModal } from './components/modals/AddExpenseModal';
import { EditExpenseModal } from './components/modals/EditExpenseModal';
import { TransferModal } from './components/modals/TransferModal';
import { AddAccountModal } from './components/modals/AddAccountModal';
import { AddPlannedModal } from './components/modals/AddPlannedModal';
import { AddDebtModal } from './components/modals/AddDebtModal';
import { SettleDebtModal } from './components/modals/SettleDebtModal';
import { ExportImportModal } from './components/modals/ExportImportModal';
import { SecurityLockModal } from './components/modals/SecurityLockModal';
import { ConfirmDeleteModal } from './components/modals/ConfirmDeleteModal';
import { AccountDetailsModal } from './components/modals/AccountDetailsModal';
import { SyncConflictModal } from './components/modals/SyncConflictModal';
import { OnboardingScreen } from './components/onboarding/OnboardingScreen';

const AmbientBackground: React.FC = React.memo(() => (
  <div style={{ transform: 'translateZ(0)' }} className="fixed inset-0 pointer-events-none overflow-hidden z-0 opacity-60 dark:opacity-30 transition-opacity">
    <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-gradient-to-br from-[#EA3B35]/25 via-rose-400/15 to-transparent blur-3xl" />
    <div className="absolute top-1/3 -right-32 w-[32rem] h-[32rem] rounded-full bg-gradient-to-br from-indigo-500/20 via-purple-400/15 to-blue-500/15 blur-3xl" />
    <div className="absolute -bottom-32 left-1/3 w-[28rem] h-[28rem] rounded-full bg-gradient-to-tr from-amber-400/20 via-rose-500/15 to-transparent blur-3xl" />
  </div>
));

const AppContent: React.FC = () => {
  const { activeTab, setActiveTab, plannedTransactions, hasCompletedOnboarding, syncStatus } = useApp();
  const [dueDismissed, setDueDismissed] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);

  // Every tab starts at the top (the old scroll position must never carry over)
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  // Tapping the tab that is already open scrolls smoothly back to the top
  useEffect(() => {
    const onTop = () => mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    window.addEventListener(SCROLL_TOP_EVENT, onTop);
    return () => window.removeEventListener(SCROLL_TOP_EVENT, onTop);
  }, []);

  if (syncStatus === 'loading') {
    return (
      <div className="flex-1 flex items-center justify-center bg-app-main text-secondary-var text-xs font-semibold space-x-2">
        <RefreshCw className="w-4 h-4 animate-spin text-[#EA3B35]" />
        <span>Loading your data...</span>
      </div>
    );
  }

  if (!hasCompletedOnboarding) {
    return (
      <div className="flex flex-col h-full w-full bg-app-main text-primary-var overflow-hidden relative safe-top">
        <AmbientBackground />
        <div className="flex-1 min-h-0 relative overflow-hidden z-10">
          <OnboardingScreen />
        </div>
        <SyncConflictModal />
      </div>
    );
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const dueCount = plannedTransactions.filter(p => p.nextDueDate <= todayStr).length;

  const renderActiveScreen = () => {
    switch (activeTab) {
      case 'home': return <HomeScreen />;
      case 'accounts': return <AccountsScreen />;
      case 'analytics': return <AnalyticsScreen />;
      case 'planned': return <PlannedScreen />;
      case 'debts': return <DebtsScreen />;
      case 'history': return <HistoryScreen />;
      case 'settings': return <SettingsScreen />;
      case 'admin': return <AdminScreen />;
      default: return <HomeScreen />;
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-app-main text-primary-var overflow-hidden transition-colors duration-200 relative safe-top">
      <AmbientBackground />

      <div className="flex flex-1 min-h-0 overflow-hidden relative z-10">
        <Sidebar />

        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <Header />

          {dueCount > 0 && !dueDismissed && (
            <div className="mx-3 sm:mx-4 md:mx-6 mt-3 p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 text-xs font-semibold flex items-center justify-between gap-3">
              <button className="text-left cursor-pointer" onClick={() => setActiveTab('planned')}>
                🔔 {dueCount} scheduled payment{dueCount > 1 ? 's are' : ' is'} due or overdue. Tap to review.
              </button>
              <button onClick={() => setDueDismissed(true)} aria-label="Dismiss" className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <main ref={mainRef} className="app-scroll flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 md:p-6 pb-8 bg-transparent">
            {renderActiveScreen()}
          </main>
        </div>
      </div>

      <BottomNav />

      {/* Global Interactive Modal Overlays */}
      <AddExpenseModal />
      <EditExpenseModal />
      <TransferModal />
      <AddAccountModal />
      <AddPlannedModal />
      <AddDebtModal />
      <SettleDebtModal />
      <ExportImportModal />
      <SecurityLockModal />
      <ConfirmDeleteModal />
      <AccountDetailsModal />
      <SyncConflictModal />
    </div>
  );

};

type AuthState =
  | { kind: 'loading' }
  | { kind: 'out'; canRegister: boolean; hasUsers: boolean; emailConfigured: boolean; error?: string }
  | { kind: 'in'; username: string; isAdmin: boolean };

export default function App() {
  const [auth, setAuth] = useState<AuthState>({ kind: 'loading' });

  // Apply the saved theme before anything is shown (also on the login screen)
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('et_desktop_settings') || 'null');
      document.documentElement.classList.toggle('dark', !!(saved && saved.isDarkMode));
    } catch {
      /* ignore */
    }
  }, []);

  const loadMe = useCallback(async () => {
    try {
      const me = await api.me();
      if (me.authenticated && me.username) {
        localStorage.setItem('et_last_user', me.username);
        const admin = !!(me.isAdmin ?? false);
        localStorage.setItem('et_is_admin', admin ? '1' : '0');
        setAuth({ kind: 'in', username: me.username, isAdmin: admin });
      } else {
        setAuth({
          kind: 'out', canRegister: me.canRegister, hasUsers: me.hasUsers, emailConfigured: me.emailConfigured,
          error: me.suspended ? (me.error || 'This account has been suspended. Please contact the administrator.') : undefined,
        });
      }
    } catch (e) {
      const cached = localStorage.getItem('et_last_user');
      if (e instanceof ApiError && e.status === 0 && cached) {
        // Offline: open the app from the local cache; it syncs when the connection is back.
        setAuth({ kind: 'in', username: cached, isAdmin: localStorage.getItem('et_is_admin') === '1' });
      } else {
        setAuth({ kind: 'out', canRegister: false, hasUsers: true, emailConfigured: false, error: 'Cannot reach the server. Check your connection and reload.' });
      }
    }
  }, []);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  const handleAuthenticated = (username: string) => {
    const previous = localStorage.getItem('et_last_user');
    if (previous && previous !== username) clearLocalCache();
    localStorage.setItem('et_last_user', username);
    setAuth({ kind: 'loading' });
    void loadMe(); // fetches isAdmin for the account that just signed in
  };

  const handleLoggedOut = useCallback(() => {
    localStorage.removeItem('et_last_user');
    setAuth({ kind: 'loading' });
    void loadMe();
  }, [loadMe]);

  if (auth.kind === 'loading') {
    return (
      <div className="flex-1 flex items-center justify-center bg-app-main text-secondary-var">
        <RefreshCw className="w-5 h-5 animate-spin text-[#EA3B35]" />
      </div>
    );
  }

  if (auth.kind === 'out') {
    return (
      <LoginScreen
        canRegister={auth.canRegister}
        hasUsers={auth.hasUsers}
        emailConfigured={auth.emailConfigured}
        initialError={auth.error}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <AdminContext.Provider value={auth.isAdmin}>
      <AppProvider username={auth.username} onLoggedOut={handleLoggedOut}>
        <AppContent />
      </AppProvider>
    </AdminContext.Provider>
  );
}
