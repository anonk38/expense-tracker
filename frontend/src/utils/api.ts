import type { Account, AccountType, FeeRates, Expense, PlannedTransaction, DebtDue, BudgetSettings, CategoryInfo } from '../types';

/** Everything that is synced to the server (PIN lock, dark mode and privacy mask stay on each device). */
export interface SyncData {
  accounts: Account[];
  expenses: Expense[];
  plannedTransactions: PlannedTransaction[];
  debtsDues: DebtDue[];
  customCategories: CategoryInfo[];
  userName: string;
  currency: string;
  budget: BudgetSettings;
  walletGroupOrder: AccountType[];
  feeRates: FeeRates;
  onboardingDone: boolean;
}

export interface MeResponse {
  authenticated: boolean;
  username?: string;
  email?: string | null;
  emailConfigured: boolean;
  canRegister: boolean;
  hasUsers: boolean;
}

export interface StateResponse {
  version: number;
  unchanged?: boolean;
  data: unknown | null;
}

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(status: number, message: string, data?: any) {
    super(message);
    this.status = status; // 0 = network error / server unreachable
    this.data = data;
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'ExpenseTracker',
      },
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server');
  }

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!res.ok) {
    throw new ApiError(res.status, (data && data.error) || `Request failed (${res.status})`, data);
  }
  return data as T;
}

export const api = {
  me: () => request<MeResponse>('GET', '/api/me'),
  login: (username: string, password: string) =>
    request<{ username: string }>('POST', '/api/login', { username, password }),
  register: (username: string, password: string, email?: string) =>
    request<{ username: string; recoveryCodes: string[]; emailPending: string | null }>('POST', '/api/register', {
      username,
      password,
      email: email || undefined,
    }),
  forgotEmail: (identifier: string) =>
    request<{ ok: boolean; message: string }>('POST', '/api/forgot/email', { identifier }),
  forgotEmailReset: (identifier: string, code: string, newPassword: string) =>
    request<{ ok: boolean }>('POST', '/api/forgot/email-reset', { identifier, code, newPassword }),
  emailStatus: () => request<{ configured: boolean; email: string | null }>('GET', '/api/email/status'),
  emailRequest: (email: string, currentPassword: string) =>
    request<{ ok: boolean }>('POST', '/api/email/request', { email, currentPassword }),
  emailVerify: (code: string) => request<{ ok: boolean; email: string }>('POST', '/api/email/verify', { code }),
  emailRemove: (currentPassword: string) =>
    request<{ ok: boolean }>('POST', '/api/email/remove', { currentPassword }),
  forgotReset: (username: string, recoveryCode: string, newPassword: string) =>
    request<{ ok: boolean; remainingCodes: number }>('POST', '/api/forgot/reset', { username, recoveryCode, newPassword }),
  recoveryStatus: () => request<{ remaining: number }>('GET', '/api/recovery/status'),
  generateRecovery: (currentPassword: string) =>
    request<{ recoveryCodes: string[] }>('POST', '/api/recovery/generate', { currentPassword }),
  logout: () => request<{ ok: boolean }>('POST', '/api/logout'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('POST', '/api/change-password', { currentPassword, newPassword }),
  getState: (since?: number) =>
    request<StateResponse>('GET', since === undefined ? '/api/state' : `/api/state?since=${since}`),
  putState: (data: SyncData, baseVersion: number) =>
    request<{ version: number }>('PUT', '/api/state', { data, baseVersion }),
};

/** Removes every locally cached copy of the user's data (used on logout / account switch). */
export const clearLocalCache = () => {
  Object.keys(localStorage)
    .filter(k => k.startsWith('et_'))
    .forEach(k => localStorage.removeItem(k));
};
