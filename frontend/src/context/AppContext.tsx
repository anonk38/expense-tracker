import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import type {
  Account,
  AccountType,
  FeeRates,
  Expense,
  PlannedTransaction,
  DebtDue,
  AppSettings,
  ExpenseTrackerBackup,
  CategoryInfo
} from '../types';
import confetti from 'canvas-confetti';
import { api, ApiError, clearLocalCache } from '../utils/api';
import type { SyncData } from '../utils/api';
import { DEFAULT_GROUP_ORDER, normalizeGroupOrder, sortAccountsByGroup } from '../utils/walletTypes';
import { DEFAULT_FEE_RATES, normalizeFeeRates } from '../utils/mobileFees';

export interface ConfirmDeleteOptions {
  title?: string;
  message: string;
  confirmText?: string;
  isDanger?: boolean;
  onConfirm: () => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  isDarkMode: false,
  hideBalance: false,
  currency: '৳',
  pinLock: null,
  budget: {
    periodType: 'MONTHLY',
    limitAmount: 10000.00
  },
  walletGroupOrder: DEFAULT_GROUP_ORDER,
  feeRates: DEFAULT_FEE_RATES
};

interface AppContextType {
  accounts: Account[];
  expenses: Expense[];
  plannedTransactions: PlannedTransaction[];
  debtsDues: DebtDue[];
  settings: AppSettings;
  searchQuery: string;
  activeCategoryFilter: string;
  activeTypeFilter: string;
  activeTab: string;
  userName: string;
  isLocked: boolean;
  hasCompletedOnboarding: boolean;
  confirmDeleteModal: ConfirmDeleteOptions | null;

  // Modals
  isAddExpenseOpen: boolean;
  isAddAccountOpen: boolean;
  isTransferOpen: boolean;
  isAddPlannedOpen: boolean;
  isAddDebtOpen: boolean;
  isSettleDebtOpen: boolean;
  selectedDebtForSettle: DebtDue | null;
  selectedAccountForDetails: Account | null;
  isExportImportOpen: boolean;
  accountToEdit: Account | null;
  setAccountToEdit: (account: Account | null) => void;
  walletGroupOrder: AccountType[];
  setFeeRates: (rates: FeeRates) => void;
  expenseToEdit: Expense | null;
  setExpenseToEdit: (expense: Expense | null) => void;
  setSelectedAccountForDetails: (account: Account | null) => void;
  completeOnboarding: (name: string, currency: string, initialWallet?: { name: string; bankName: string; cardType: any; startingBalance: number }) => void;
  resetOnboarding: () => void;

  // State Setters & Actions
  setActiveTab: (tab: string) => void;
  setSearchQuery: (query: string) => void;
  setActiveCategoryFilter: (cat: string) => void;
  setActiveTypeFilter: (type: string) => void;
  setUserName: (name: string) => void;
  setCurrency: (currency: string) => void;
  toggleDarkMode: () => void;
  toggleHideBalance: () => void;
  setPinLock: (pin: string | null) => void;
  unlockApp: (pin: string) => boolean;
  lockApp: () => void;
  setBudgetPeriod: (periodType: 'WEEKLY' | 'MONTHLY' | 'CUSTOM', limit: number) => void;

  // Modal Actions
  setIsAddExpenseOpen: (open: boolean) => void;
  setIsAddAccountOpen: (open: boolean) => void;
  setIsTransferOpen: (open: boolean) => void;
  setIsAddPlannedOpen: (open: boolean) => void;
  setIsAddDebtOpen: (open: boolean) => void;
  openSettleDebtModal: (debt: DebtDue) => void;
  setIsSettleDebtOpen: (open: boolean) => void;
  setIsExportImportOpen: (open: boolean) => void;
  requestDeleteConfirmation: (options: ConfirmDeleteOptions) => void;
  closeDeleteConfirmation: () => void;

  // CRUD Operations
  addExpense: (expense: Omit<Expense, 'id'>) => void;
  deleteExpense: (id: string) => void;
  updateExpense: (id: string, data: Omit<Expense, 'id'>) => void;
  getTransferLegs: (expense: Expense) => { out: Expense; in: Expense } | null;
  updateTransfer: (expenseId: string, data: TransferUpdate) => void;
  addAccount: (account: Omit<Account, 'id' | 'currentBalance'>) => void;
  deleteAccount: (id: string) => void;
  updateAccount: (id: string, data: AccountUpdate) => void;
  moveAccount: (id: string, direction: 'up' | 'down') => void;
  moveWalletGroup: (type: AccountType, direction: 'up' | 'down') => void;
  transferFunds: (fromWalletId: string, toWalletId: string, amount: number, note: string) => boolean;
  addPlannedTransaction: (plan: Omit<PlannedTransaction, 'id'>) => void;
  deletePlannedTransaction: (id: string) => void;
  payPlannedTransaction: (plan: PlannedTransaction) => void;
  skipPlannedTransaction: (planId: string) => void;
  addDebtDue: (debt: Omit<DebtDue, 'id' | 'paidAmount' | 'isSettled'>) => void;
  settleDebtDue: (debtId: string, amountToPay: number, logAsTransaction: boolean, targetWalletId?: string) => void;
  deleteDebtDue: (id: string) => void;

  // Custom Categories
  customCategories: CategoryInfo[];
  addCustomCategory: (cat: Omit<CategoryInfo, 'id' | 'isCustom'>) => void;
  deleteCustomCategory: (id: string) => void;

  // Account & server sync
  username: string;
  syncStatus: SyncStatus;
  syncConflict: SyncConflict | null;
  syncNow: () => void;
  logout: () => Promise<void>;
  resolveConflictUseServer: () => void;
  resolveConflictKeepMine: () => void;

  // Backup Sync
  importBackupData: (backup: ExpenseTrackerBackup) => void;
  clearAllData: () => void;
  triggerConfetti: () => void;
}

export interface TransferUpdate {
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  date: string;
  note: string;
}

export interface AccountUpdate {
  name: string;
  bankName: string;
  cardType: AccountType;
  colorHex: string;
  isExcluded: boolean;
  currentBalance: number;
  theme?: string;
  cardLast4?: string;
}

export type SyncStatus = 'loading' | 'synced' | 'saving' | 'offline' | 'error';

export interface SyncConflict {
  serverData: SyncData | null;
  serverVersion: number;
}

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Fills in defaults so older / partial server data can never crash the UI. */
const normalizeSyncData = (raw: any): SyncData => {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    accounts: arr<Account>(r.accounts),
    expenses: arr<Expense>(r.expenses),
    plannedTransactions: arr<PlannedTransaction>(r.plannedTransactions),
    debtsDues: arr<DebtDue>(r.debtsDues),
    customCategories: arr<CategoryInfo>(r.customCategories),
    userName: typeof r.userName === 'string' && r.userName ? r.userName : 'User',
    currency: typeof r.currency === 'string' && r.currency ? r.currency : DEFAULT_SETTINGS.currency,
    budget: r.budget && typeof r.budget === 'object' ? r.budget : DEFAULT_SETTINGS.budget,
    walletGroupOrder: normalizeGroupOrder(r.walletGroupOrder),
    feeRates: normalizeFeeRates(r.feeRates),
    onboardingDone: r.onboardingDone === true
  };
};

const AppContext = createContext<AppContextType | undefined>(undefined);

// Helper to filter out any old demo items from localStorage
const sanitizeLoaded = <T extends { id: string }>(savedJson: string | null): T[] => {
  if (!savedJson) return [];
  try {
    const parsed: T[] = JSON.parse(savedJson);
    if (!Array.isArray(parsed)) return [];
    // Remove old demo IDs if present
    return parsed.filter(item => !item.id.startsWith('exp-') && !item.id.startsWith('acc-') && !item.id.startsWith('plan-') && !item.id.startsWith('debt-'));
  } catch (e) {
    return [];
  }
};

interface AppProviderProps {
  children: React.ReactNode;
  username: string;
  onLoggedOut: () => void;
}

export const AppProvider: React.FC<AppProviderProps> = ({ children, username, onLoggedOut }) => {
  // Empty data by default - NO DEMO DATA
  const [accounts, setAccounts] = useState<Account[]>(() => {
    return sanitizeLoaded<Account>(localStorage.getItem('et_desktop_accounts'));
  });

  const [expenses, setExpenses] = useState<Expense[]>(() => {
    return sanitizeLoaded<Expense>(localStorage.getItem('et_desktop_expenses'));
  });

  const [plannedTransactions, setPlannedTransactions] = useState<PlannedTransaction[]>(() => {
    return sanitizeLoaded<PlannedTransaction>(localStorage.getItem('et_desktop_planned'));
  });

  const [debtsDues, setDebtsDues] = useState<DebtDue[]>(() => {
    return sanitizeLoaded<DebtDue>(localStorage.getItem('et_desktop_debts'));
  });

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('et_desktop_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed) {
          if (!parsed.currency || parsed.currency === '$') {
            parsed.currency = '৳';
          }
          parsed.walletGroupOrder = normalizeGroupOrder(parsed.walletGroupOrder);
          parsed.feeRates = normalizeFeeRates(parsed.feeRates);
          return parsed;
        }
      } catch (e) {}
    }
    return DEFAULT_SETTINGS;
  });

  const [userName, setUserNameState] = useState<string>(() => {
    return localStorage.getItem('et_desktop_username') || 'User';
  });

  const [isLocked, setIsLocked] = useState<boolean>(() => {
    return !!settings.pinLock;
  });

  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean>(() => {
    return localStorage.getItem('et_desktop_onboarding_completed') === 'true';
  });

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('ALL');
  const [activeTypeFilter, setActiveTypeFilter] = useState<string>('ALL');
  const [activeTab, setActiveTab] = useState<string>('home');
  const [customCategories, setCustomCategories] = useState<CategoryInfo[]>(() => {
    const saved = localStorage.getItem('et_desktop_custom_categories');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return [];
  });

  // Modals
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState<boolean>(false);
  const [isAddAccountOpen, setIsAddAccountOpen] = useState<boolean>(false);
  const [isTransferOpen, setIsTransferOpen] = useState<boolean>(false);
  const [isAddPlannedOpen, setIsAddPlannedOpen] = useState<boolean>(false);
  const [isAddDebtOpen, setIsAddDebtOpen] = useState<boolean>(false);
  const [isSettleDebtOpen, setIsSettleDebtOpen] = useState<boolean>(false);
  const [selectedDebtForSettle, setSelectedDebtForSettle] = useState<DebtDue | null>(null);
  const [selectedAccountForDetails, setSelectedAccountForDetails] = useState<Account | null>(null);
  const [isExportImportOpen, setIsExportImportOpen] = useState<boolean>(false);
  const [expenseToEdit, setExpenseToEdit] = useState<Expense | null>(null);
  const [accountToEdit, setAccountToEdit] = useState<Account | null>(null);
  const walletGroupOrder = useMemo(() => normalizeGroupOrder(settings.walletGroupOrder), [settings.walletGroupOrder]);
  const feeRates = useMemo(() => normalizeFeeRates(settings.feeRates), [settings.feeRates]);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<ConfirmDeleteOptions | null>(null);

  const requestDeleteConfirmation = (options: ConfirmDeleteOptions) => {
    setConfirmDeleteModal(options);
  };

  const closeDeleteConfirmation = () => {
    setConfirmDeleteModal(null);
  };

  // Sync state to localStorage
  useEffect(() => {
    localStorage.setItem('et_desktop_accounts', JSON.stringify(accounts));
  }, [accounts]);

  useEffect(() => {
    localStorage.setItem('et_desktop_expenses', JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem('et_desktop_planned', JSON.stringify(plannedTransactions));
  }, [plannedTransactions]);

  useEffect(() => {
    localStorage.setItem('et_desktop_debts', JSON.stringify(debtsDues));
  }, [debtsDues]);

  useEffect(() => {
    localStorage.setItem('et_desktop_custom_categories', JSON.stringify(customCategories));
  }, [customCategories]);

  useEffect(() => {
    localStorage.setItem('et_desktop_settings', JSON.stringify(settings));
    if (settings.isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [settings]);


  // ---------------------------------------------------------------------------
  // Server sync (Flask API). The server keeps one JSON document per user.
  // localStorage stays as an offline cache; the server copy is the source of truth.
  // ---------------------------------------------------------------------------
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('loading');
  const [syncConflict, setSyncConflict] = useState<SyncConflict | null>(null);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [syncTick, setSyncTick] = useState<number>(0);

  const serverVersionRef = useRef<number>(Number(localStorage.getItem('et_sync_version')) || 0);
  const lastSyncedJsonRef = useRef<string>('');
  const savingRef = useRef<boolean>(false);
  const hydratedRef = useRef<boolean>(false);
  const conflictRef = useRef<SyncConflict | null>(null);
  const saveTimerRef = useRef<number | undefined>(undefined);

  const payloadJson = useMemo(() => {
    const payload: SyncData = {
      accounts,
      expenses,
      plannedTransactions,
      debtsDues,
      customCategories,
      userName,
      currency: settings.currency,
      budget: settings.budget,
      walletGroupOrder,
      feeRates,
      onboardingDone: hasCompletedOnboarding
    };
    return JSON.stringify(payload);
  }, [accounts, expenses, plannedTransactions, debtsDues, customCategories, userName, settings.currency, settings.budget, walletGroupOrder, feeRates, hasCompletedOnboarding]);

  const latestJsonRef = useRef<string>(payloadJson);
  useEffect(() => {
    latestJsonRef.current = payloadJson;
  }, [payloadJson]);

  useEffect(() => {
    conflictRef.current = syncConflict;
  }, [syncConflict]);

  const handleUnauthorized = useCallback(() => {
    clearLocalCache();
    onLoggedOut();
  }, [onLoggedOut]);

  const applyServerData = useCallback((data: SyncData) => {
    setAccounts(data.accounts);
    setExpenses(data.expenses);
    setPlannedTransactions(data.plannedTransactions);
    setDebtsDues(data.debtsDues);
    setCustomCategories(data.customCategories);
    setUserNameState(data.userName);
    localStorage.setItem('et_desktop_username', data.userName);
    setSettings(prev => ({ ...prev, currency: data.currency, budget: data.budget, walletGroupOrder: data.walletGroupOrder, feeRates: data.feeRates }));
    setHasCompletedOnboarding(data.onboardingDone);
    if (data.onboardingDone) {
      localStorage.setItem('et_desktop_onboarding_completed', 'true');
    } else {
      localStorage.removeItem('et_desktop_onboarding_completed');
    }
  }, []);

  const acceptServerState = useCallback((version: number, raw: unknown) => {
    const data = normalizeSyncData(raw);
    serverVersionRef.current = version;
    localStorage.setItem('et_sync_version', String(version));
    lastSyncedJsonRef.current = JSON.stringify(data);
    applyServerData(data);
  }, [applyServerData]);

  // 1) First load: pull the server copy
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.getState();
        if (cancelled) return;
        if (res.data) {
          acceptServerState(res.version, res.data);
        } else {
          // Brand-new account on the server: whatever is local gets uploaded.
          serverVersionRef.current = res.version;
          lastSyncedJsonRef.current = '';
        }
        setSyncStatus('synced');
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          handleUnauthorized();
          return;
        }
        // Offline / server down: keep working from the local cache, push later.
        lastSyncedJsonRef.current = '';
        setSyncStatus('offline');
      }
      hydratedRef.current = true;
      setIsHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [acceptServerState, handleUnauthorized]);

  // 2) Push local changes (debounced)
  const pushToServer = useCallback(async () => {
    if (savingRef.current || conflictRef.current) return;
    const json = latestJsonRef.current;
    if (json === lastSyncedJsonRef.current) return;
    savingRef.current = true;
    setSyncStatus('saving');
    try {
      const res = await api.putState(JSON.parse(json) as SyncData, serverVersionRef.current);
      serverVersionRef.current = res.version;
      localStorage.setItem('et_sync_version', String(res.version));
      lastSyncedJsonRef.current = json;
      setSyncStatus('synced');
      setSyncTick(t => t + 1); // re-check: more edits may have happened while saving
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        handleUnauthorized();
      } else if (e instanceof ApiError && e.status === 409) {
        setSyncConflict({
          serverData: e.data && e.data.data ? normalizeSyncData(e.data.data) : null,
          serverVersion: e.data && typeof e.data.version === 'number' ? e.data.version : 0
        });
        setSyncStatus('error');
      } else {
        setSyncStatus('offline');
      }
    } finally {
      savingRef.current = false;
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    if (!isHydrated || syncConflict) return;
    if (payloadJson === lastSyncedJsonRef.current) return;
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void pushToServer();
    }, 700);
    return () => window.clearTimeout(saveTimerRef.current);
  }, [payloadJson, isHydrated, syncConflict, syncTick, pushToServer]);

  // 3) Pull changes made on other devices (focus, every 20 s, back online)
  const pullFromServer = useCallback(async () => {
    if (!hydratedRef.current || savingRef.current || conflictRef.current) return;
    if (latestJsonRef.current !== lastSyncedJsonRef.current) {
      setSyncTick(t => t + 1); // local changes pending -> push first
      return;
    }
    try {
      const res = await api.getState(serverVersionRef.current);
      // Ignore the result if the user edited something while we were waiting.
      if (savingRef.current || latestJsonRef.current !== lastSyncedJsonRef.current) return;
      if (!res.unchanged && res.data && res.version !== serverVersionRef.current) {
        acceptServerState(res.version, res.data);
      }
      setSyncStatus('synced');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) handleUnauthorized();
      else setSyncStatus('offline');
    }
  }, [acceptServerState, handleUnauthorized]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void pullFromServer();
    };
    const onOnline = () => void pullFromServer();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void pullFromServer();
    }, 20000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [pullFromServer]);

  const syncNow = () => {
    setSyncTick(t => t + 1);
    void pullFromServer();
  };

  const resolveConflictUseServer = () => {
    const c = syncConflict;
    if (!c) return;
    if (c.serverData) {
      acceptServerState(c.serverVersion, c.serverData);
    } else {
      serverVersionRef.current = c.serverVersion;
    }
    setSyncConflict(null);
    setSyncStatus('synced');
  };

  const resolveConflictKeepMine = () => {
    const c = syncConflict;
    if (!c) return;
    serverVersionRef.current = c.serverVersion; // overwrite the server copy on the next push
    setSyncConflict(null);
    setSyncTick(t => t + 1);
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      /* already logged out or offline: still clear this device */
    }
    clearLocalCache();
    onLoggedOut();
  };

  // Ctrl+Alt+E opens "Log Transaction" (replaces the Electron global shortcut)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && e.code === 'KeyE') {
        e.preventDefault();
        setIsAddExpenseOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const setUserName = (name: string) => {
    setUserNameState(name);
    localStorage.setItem('et_desktop_username', name);
  };

  const setCurrency = (currencySymbol: string) => {
    setSettings(prev => ({ ...prev, currency: currencySymbol }));
  };

  const triggerConfetti = () => {
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 }
    });
  };

  const toggleDarkMode = () => {
    setSettings(prev => ({ ...prev, isDarkMode: !prev.isDarkMode }));
  };

  const toggleHideBalance = () => {
    setSettings(prev => ({ ...prev, hideBalance: !prev.hideBalance }));
  };

  const setPinLock = (pin: string | null) => {
    setSettings(prev => ({ ...prev, pinLock: pin }));
  };

  const unlockApp = (pin: string): boolean => {
    if (settings.pinLock === pin) {
      setIsLocked(false);
      return true;
    }
    return false;
  };

  const lockApp = () => {
    if (settings.pinLock) {
      setIsLocked(true);
    }
  };

  const setBudgetPeriod = (periodType: 'WEEKLY' | 'MONTHLY' | 'CUSTOM', limitAmount: number) => {
    setSettings(prev => ({
      ...prev,
      budget: { ...prev.budget, periodType, limitAmount }
    }));
  };

  // CRUD: Expenses
  const addExpense = (expenseData: Omit<Expense, 'id'>) => {
    const newId = `usr-exp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newExpense: Expense = { ...expenseData, id: newId };

    setExpenses(prev => [newExpense, ...prev]);

    // Update account balance if walletId exists
    if (expenseData.walletId) {
      setAccounts(prev =>
        prev.map(acc => {
          if (acc.id === expenseData.walletId) {
            const delta = expenseData.type === 'INCOME' ? expenseData.amount : -expenseData.amount;
            return { ...acc, currentBalance: acc.currentBalance + delta };
          }
          return acc;
        })
      );
    }

    if (expenseData.type === 'INCOME') {
      triggerConfetti();
    }
  };

  // A transfer is stored as two linked entries (money out + money in). Find both.
  const getTransferLegs = (expense: Expense): { out: Expense; in: Expense } | null => {
    if (expense.category !== 'Transfer') return null;
    const partner = expenses.find(
      e =>
        e.id !== expense.id &&
        e.category === 'Transfer' &&
        e.date === expense.date &&
        e.amount === expense.amount &&
        e.type !== expense.type
    );
    if (!partner) return null;
    return expense.type === 'EXPENSE' ? { out: expense, in: partner } : { out: partner, in: expense };
  };

  const deleteExpense = (id: string) => {
    const target = expenses.find(e => e.id === id);
    if (!target) return;

    // Deleting one side of a transfer removes both sides.
    const targets: Expense[] = [target];
    const legs = getTransferLegs(target);
    if (legs) targets.push(target.id === legs.out.id ? legs.in : legs.out);

    const ids = new Set(targets.map(t => t.id));
    setExpenses(prev => prev.filter(e => !ids.has(e.id)));

    setAccounts(prev =>
      prev.map(acc => {
        let balance = acc.currentBalance;
        targets.forEach(t => {
          if (t.walletId === acc.id) {
            balance += t.type === 'INCOME' ? -t.amount : t.amount;
          }
        });
        return balance === acc.currentBalance ? acc : { ...acc, currentBalance: balance };
      })
    );
  };

  // Edit a transfer: amount, from/to wallet, date and note. Both sides and both balances are updated.
  const updateTransfer = (expenseId: string, data: TransferUpdate) => {
    const target = expenses.find(e => e.id === expenseId);
    if (!target) return;
    const legs = getTransferLegs(target);
    if (!legs) return;
    const fromWallet = accounts.find(a => a.id === data.fromWalletId);
    const toWallet = accounts.find(a => a.id === data.toWalletId);
    if (!fromWallet || !toWallet || data.fromWalletId === data.toWalletId || data.amount <= 0) return;

    setExpenses(prev =>
      prev.map(e => {
        if (e.id === legs.out.id) {
          return {
            ...e,
            title: `Transfer to ${toWallet.name}`,
            amount: data.amount,
            walletId: data.fromWalletId,
            date: data.date,
            note: data.note || `Transfer to ${toWallet.name}`
          };
        }
        if (e.id === legs.in.id) {
          return {
            ...e,
            title: `Transfer from ${fromWallet.name}`,
            amount: data.amount,
            walletId: data.toWalletId,
            date: data.date,
            note: data.note || `Transfer from ${fromWallet.name}`
          };
        }
        return e;
      })
    );

    setAccounts(prev =>
      prev.map(acc => {
        let balance = acc.currentBalance;
        // undo the old transfer
        if (acc.id === legs.out.walletId) balance += legs.out.amount;
        if (acc.id === legs.in.walletId) balance -= legs.in.amount;
        // apply the new one
        if (acc.id === data.fromWalletId) balance -= data.amount;
        if (acc.id === data.toWalletId) balance += data.amount;
        return balance === acc.currentBalance ? acc : { ...acc, currentBalance: balance };
      })
    );
  };

  const updateExpense = (id: string, data: Omit<Expense, 'id'>) => {
    const old = expenses.find(e => e.id === id);
    if (!old) return;

    setExpenses(prev => prev.map(e => (e.id === id ? { ...data, id } : e)));

    // Undo the old effect on its wallet, apply the new one on the (possibly different) wallet
    setAccounts(prev =>
      prev.map(acc => {
        let balance = acc.currentBalance;
        if (acc.id === old.walletId) balance += old.type === 'INCOME' ? -old.amount : old.amount;
        if (acc.id === data.walletId) balance += data.type === 'INCOME' ? data.amount : -data.amount;
        return balance === acc.currentBalance ? acc : { ...acc, currentBalance: balance };
      })
    );
  };

  // CRUD: Accounts
  const addAccount = (accData: Omit<Account, 'id' | 'currentBalance'>) => {
    const newAcc: Account = {
      ...accData,
      id: `usr-acc-${Date.now()}`,
      currentBalance: accData.startingBalance
    };
    setAccounts(prev => sortAccountsByGroup([...prev, newAcc], walletGroupOrder));
  };

  const deleteAccount = (id: string) => {
    setAccounts(prev => prev.filter(a => a.id !== id));
  };

  // Edit a wallet. Changing the balance shifts the opening balance by the same amount,
  // so "opening balance + all transactions = current balance" always stays true.
  const updateAccount = (id: string, data: AccountUpdate) => {
    setAccounts(prev =>
      sortAccountsByGroup(
        prev.map(a => {
          if (a.id !== id) return a;
          const delta = data.currentBalance - a.currentBalance;
          return {
            ...a,
            name: data.name,
            bankName: data.bankName,
            cardType: data.cardType,
            colorHex: data.colorHex,
            theme: data.theme,
            cardLast4: data.cardLast4,
            isExcluded: data.isExcluded,
            currentBalance: data.currentBalance,
            startingBalance: Math.round((a.startingBalance + delta) * 100) / 100
          };
        }),
        walletGroupOrder
      )
    );
  };

  const setFeeRates = (rates: FeeRates) => {
    setSettings(prev => ({ ...prev, feeRates: normalizeFeeRates(rates) }));
  };

  // Move a wallet up/down inside its own section
  const moveAccount = (id: string, direction: 'up' | 'down') => {
    setAccounts(prev => {
      const index = prev.findIndex(a => a.id === id);
      if (index === -1) return prev;
      const type = prev[index].cardType;
      const sameType = prev.map((a, i) => (a.cardType === type ? i : -1)).filter(i => i >= 0);
      const pos = sameType.indexOf(index);
      const targetPos = direction === 'up' ? pos - 1 : pos + 1;
      if (targetPos < 0 || targetPos >= sameType.length) return prev;
      const next = [...prev];
      const from = sameType[pos];
      const to = sameType[targetPos];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  };

  // Move a whole section (Bank, Mobile Banking, DPS...) up/down relative to the visible sections
  const moveWalletGroup = (type: AccountType, direction: 'up' | 'down') => {
    const visible = walletGroupOrder.filter(t => accounts.some(a => a.cardType === t));
    const idx = visible.indexOf(type);
    const neighbour = visible[direction === 'up' ? idx - 1 : idx + 1];
    if (idx === -1 || !neighbour) return;
    const next = [...walletGroupOrder];
    const i = next.indexOf(type);
    const j = next.indexOf(neighbour);
    next[i] = neighbour;
    next[j] = type;
    setSettings(prev => ({ ...prev, walletGroupOrder: next }));
    setAccounts(prev => sortAccountsByGroup(prev, next));
  };

  // Transfer
  const transferFunds = (fromWalletId: string, toWalletId: string, amount: number, note: string): boolean => {
    if (fromWalletId === toWalletId || amount <= 0) return false;

    const fromWallet = accounts.find(a => a.id === fromWalletId);
    const toWallet = accounts.find(a => a.id === toWalletId);

    if (!fromWallet || !toWallet) return false;

    const timestamp = new Date().toISOString();

    const outExpense: Expense = {
      id: `usr-tr-out-${Date.now()}`,
      title: `Transfer to ${toWallet.name}`,
      amount,
      type: 'EXPENSE',
      category: 'Transfer',
      categoryIcon: 'ArrowRightLeft',
      walletId: fromWalletId,
      date: timestamp,
      tags: ['transfer'],
      note: note || `Transfer to ${toWallet.name}`
    };

    const inExpense: Expense = {
      id: `usr-tr-in-${Date.now()}`,
      title: `Transfer from ${fromWallet.name}`,
      amount,
      type: 'INCOME',
      category: 'Transfer',
      categoryIcon: 'ArrowRightLeft',
      walletId: toWalletId,
      date: timestamp,
      tags: ['transfer'],
      note: note || `Transfer from ${fromWallet.name}`
    };

    setExpenses(prev => [outExpense, inExpense, ...prev]);

    setAccounts(prev =>
      prev.map(a => {
        if (a.id === fromWalletId) return { ...a, currentBalance: a.currentBalance - amount };
        if (a.id === toWalletId) return { ...a, currentBalance: a.currentBalance + amount };
        return a;
      })
    );

    return true;
  };

  // Planned Transactions
  const addPlannedTransaction = (planData: Omit<PlannedTransaction, 'id'>) => {
    const newPlan: PlannedTransaction = { ...planData, id: `usr-plan-${Date.now()}` };
    setPlannedTransactions(prev => [...prev, newPlan]);
  };

  const deletePlannedTransaction = (id: string) => {
    setPlannedTransactions(prev => prev.filter(p => p.id !== id));
  };

  const payPlannedTransaction = (plan: PlannedTransaction) => {
    addExpense({
      title: plan.title,
      amount: plan.amount,
      type: plan.type,
      category: plan.category,
      categoryIcon: plan.type === 'INCOME' ? 'Briefcase' : 'Film',
      walletId: plan.walletId,
      date: new Date().toISOString(),
      tags: ['recurring', plan.category.toLowerCase()],
      note: `Scheduled ${plan.frequency.toLowerCase()} payment`
    });

    const current = new Date(plan.nextDueDate);
    if (plan.frequency === 'DAILY') current.setDate(current.getDate() + 1);
    else if (plan.frequency === 'WEEKLY') current.setDate(current.getDate() + 7);
    else if (plan.frequency === 'MONTHLY') current.setMonth(current.getMonth() + 1);
    else if (plan.frequency === 'YEARLY') current.setFullYear(current.getFullYear() + 1);

    setPlannedTransactions(prev =>
      prev.map(p => (p.id === plan.id ? { ...p, nextDueDate: current.toISOString().split('T')[0] } : p))
    );
  };

  const skipPlannedTransaction = (planId: string) => {
    setPlannedTransactions(prev =>
      prev.map(p => {
        if (p.id === planId) {
          const current = new Date(p.nextDueDate);
          if (p.frequency === 'DAILY') current.setDate(current.getDate() + 1);
          else if (p.frequency === 'WEEKLY') current.setDate(current.getDate() + 7);
          else if (p.frequency === 'MONTHLY') current.setMonth(current.getMonth() + 1);
          else if (p.frequency === 'YEARLY') current.setFullYear(current.getFullYear() + 1);
          return { ...p, nextDueDate: current.toISOString().split('T')[0] };
        }
        return p;
      })
    );
  };

  // Debts
  const addDebtDue = (debtData: Omit<DebtDue, 'id' | 'paidAmount' | 'isSettled'>) => {
    const newDebt: DebtDue = {
      ...debtData,
      id: `usr-debt-${Date.now()}`,
      paidAmount: 0,
      isSettled: false
    };
    setDebtsDues(prev => [newDebt, ...prev]);
  };

  const openSettleDebtModal = (debt: DebtDue) => {
    setSelectedDebtForSettle(debt);
    setIsSettleDebtOpen(true);
  };

  const settleDebtDue = (
    debtId: string,
    amountToPay: number,
    logAsTransaction: boolean,
    targetWalletId?: string
  ) => {
    const debt = debtsDues.find(d => d.id === debtId);
    if (!debt) return;

    const updatedPaid = debt.paidAmount + amountToPay;
    const isSettled = updatedPaid >= debt.amount;

    setDebtsDues(prev =>
      prev.map(d => (d.id === debtId ? { ...d, paidAmount: updatedPaid, isSettled } : d))
    );

    if (logAsTransaction && targetWalletId) {
      const type = debt.type === 'LENT' ? 'INCOME' : 'EXPENSE';
      addExpense({
        title: `Debt Repayment: ${debt.personName}`,
        amount: amountToPay,
        type,
        category: 'Debt Settlement',
        categoryIcon: 'Shield',
        walletId: targetWalletId,
        date: new Date().toISOString(),
        tags: ['debt', debt.type.toLowerCase()],
        note: `Settlement for ${debt.personName}`
      });
    }

    if (isSettled) {
      triggerConfetti();
    }
  };

  const deleteDebtDue = (id: string) => {
    setDebtsDues(prev => prev.filter(d => d.id !== id));
  };

  const addCustomCategory = (catData: Omit<CategoryInfo, 'id' | 'isCustom'>) => {
    const newCat: CategoryInfo = {
      ...catData,
      id: `cat-${Date.now()}`,
      isCustom: true
    };
    setCustomCategories(prev => [...prev, newCat]);
  };

  const deleteCustomCategory = (id: string) => {
    setCustomCategories(prev => prev.filter(c => c.id !== id));
  };

  const completeOnboarding = (
    name: string,
    currency: string,
    initialWallet?: { name: string; bankName: string; cardType: any; startingBalance: number }
  ) => {
    setUserNameState(name);
    localStorage.setItem('et_desktop_username', name);
    setSettings(prev => ({ ...prev, currency }));

    if (initialWallet && initialWallet.name.trim()) {
      addAccount({
        name: initialWallet.name.trim(),
        bankName: initialWallet.bankName.trim() || 'Primary Bank',
        cardType: initialWallet.cardType || 'bank',
        startingBalance: Number(initialWallet.startingBalance) || 0,
        colorHex: '#EA3B35',
        isExcluded: false
      });
    }

    localStorage.setItem('et_desktop_onboarding_completed', 'true');
    setHasCompletedOnboarding(true);
    triggerConfetti();
  };

  const resetOnboarding = () => {
    localStorage.removeItem('et_desktop_onboarding_completed');
    setHasCompletedOnboarding(false);
  };

  const importBackupData = (backup: ExpenseTrackerBackup) => {
    if (backup.accounts) setAccounts(backup.accounts);
    if (backup.expenses) setExpenses(backup.expenses);
    if (backup.plannedTransactions) setPlannedTransactions(backup.plannedTransactions);
    if (backup.debtsDues) setDebtsDues(backup.debtsDues);
    if (backup.settings) {
      // Only business settings come from a backup file. PIN lock, theme and privacy mask stay as set on this device.
      const b = backup.settings;
      setSettings(prev => ({
        ...prev,
        currency: typeof b.currency === 'string' && b.currency.length <= 4 ? b.currency : prev.currency,
        budget: b.budget && typeof b.budget === 'object' ? b.budget : prev.budget,
        walletGroupOrder: normalizeGroupOrder(b.walletGroupOrder),
        feeRates: normalizeFeeRates(b.feeRates)
      }));
    }
    triggerConfetti();
  };

  const clearAllData = () => {
    setAccounts([]);
    setExpenses([]);
    setPlannedTransactions([]);
    setDebtsDues([]);
    localStorage.removeItem('et_desktop_accounts');
    localStorage.removeItem('et_desktop_expenses');
    localStorage.removeItem('et_desktop_planned');
    localStorage.removeItem('et_desktop_debts');
    localStorage.removeItem('et_desktop_onboarding_completed');
    setHasCompletedOnboarding(false);
  };

  return (
    <AppContext.Provider
      value={{
        accounts,
        expenses,
        plannedTransactions,
        debtsDues,
        settings,
        searchQuery,
        activeCategoryFilter,
        activeTypeFilter,
        activeTab,
        userName,
        isLocked,
        hasCompletedOnboarding,
        confirmDeleteModal,
        isAddExpenseOpen,
        isAddAccountOpen,
        isTransferOpen,
        isAddPlannedOpen,
        isAddDebtOpen,
        isSettleDebtOpen,
        selectedDebtForSettle,
        selectedAccountForDetails,
        isExportImportOpen,
        accountToEdit,
        setAccountToEdit,
        walletGroupOrder,
        setFeeRates,
        expenseToEdit,
        setExpenseToEdit,
        setSelectedAccountForDetails,
        requestDeleteConfirmation,
        closeDeleteConfirmation,
        setActiveTab,
        setSearchQuery,
        setActiveCategoryFilter,
        setActiveTypeFilter,
        setUserName,
        setCurrency,
        toggleDarkMode,
        toggleHideBalance,
        setPinLock,
        unlockApp,
        lockApp,
        setBudgetPeriod,
        setIsAddExpenseOpen,
        setIsAddAccountOpen,
        setIsTransferOpen,
        setIsAddPlannedOpen,
        setIsAddDebtOpen,
        openSettleDebtModal,
        setIsSettleDebtOpen,
        setIsExportImportOpen,
        addExpense,
        deleteExpense,
        updateExpense,
        getTransferLegs,
        updateTransfer,
        addAccount,
        deleteAccount,
        updateAccount,
        moveAccount,
        moveWalletGroup,
        transferFunds,
        addPlannedTransaction,
        deletePlannedTransaction,
        payPlannedTransaction,
        skipPlannedTransaction,
        addDebtDue,
        settleDebtDue,
        deleteDebtDue,
        customCategories,
        addCustomCategory,
        deleteCustomCategory,
        completeOnboarding,
        resetOnboarding,
        username,
        syncStatus,
        syncConflict,
        syncNow,
        logout,
        resolveConflictUseServer,
        resolveConflictKeepMine,
        importBackupData,
        clearAllData,
        triggerConfetti
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
