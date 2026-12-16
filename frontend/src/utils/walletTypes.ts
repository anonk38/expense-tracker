import type { AccountType } from '../types';

export interface WalletTypeInfo {
  type: AccountType;
  label: string;        // single wallet, e.g. "Bank Account"
  groupLabel: string;   // section heading, e.g. "Bank Accounts"
}

/** Default order of the wallet sections (the user can rearrange it on the Wallets page). */
export const DEFAULT_GROUP_ORDER: AccountType[] = ['bank', 'mobile', 'cash', 'dps', 'savings', 'investment', 'credit'];

export const WALLET_TYPES: WalletTypeInfo[] = [
  { type: 'bank', label: 'Bank Account', groupLabel: 'Bank Accounts' },
  { type: 'mobile', label: 'Mobile Banking', groupLabel: 'Mobile Banking' },
  { type: 'cash', label: 'Cash', groupLabel: 'Cash' },
  { type: 'dps', label: 'DPS / Fixed Deposit', groupLabel: 'DPS / Fixed Deposit' },
  { type: 'savings', label: 'Savings', groupLabel: 'Savings' },
  { type: 'investment', label: 'Investment', groupLabel: 'Investments' },
  { type: 'credit', label: 'Credit Card', groupLabel: 'Credit Cards' }
];

export const getTypeInfo = (type: string): WalletTypeInfo =>
  WALLET_TYPES.find(t => t.type === type) || { type: type as AccountType, label: type, groupLabel: type };

/** Quick presets for Bangladeshi mobile banking apps (colors are approximate brand colors). */
export const MOBILE_BANKING_PRESETS = [
  { name: 'bKash', color: '#E2136E' },
  { name: 'Nagad', color: '#F6921E' },
  { name: 'Rocket', color: '#8C3494' },
  { name: 'Upay', color: '#00A859' }
];

/** Suggestions for the "Bank / Provider" field. */
export const BANK_SUGGESTIONS = [
  'Dutch-Bangla Bank', 'BRAC Bank', 'City Bank', 'Islami Bank', 'Sonali Bank', 'Janata Bank',
  'Agrani Bank', 'Rupali Bank', 'Eastern Bank', 'Prime Bank', 'Pubali Bank', 'Mutual Trust Bank',
  'Southeast Bank', 'Standard Chartered', 'HSBC', 'AB Bank', 'Bank Asia', 'Trust Bank', 'Post Office'
];

export const COLOR_PRESETS = ['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#EF4444', '#EC4899', '#06B6D4', '#E2136E', '#F6921E', '#8C3494'];

/** Makes sure the saved order contains every type exactly once (older data may miss new types). */
export const normalizeGroupOrder = (saved?: unknown): AccountType[] => {
  const valid = new Set<string>(DEFAULT_GROUP_ORDER);
  const result: AccountType[] = [];
  if (Array.isArray(saved)) {
    saved.forEach(t => {
      if (typeof t === 'string' && valid.has(t) && !result.includes(t as AccountType)) result.push(t as AccountType);
    });
  }
  DEFAULT_GROUP_ORDER.forEach(t => {
    if (!result.includes(t)) result.push(t);
  });
  return result;
};

/** Stable sort so wallets of the same section sit together, in section order. */
export const sortAccountsByGroup = <T extends { cardType: string }>(accounts: T[], order: AccountType[]): T[] => {
  const rank = (t: string) => {
    const i = order.indexOf(t as AccountType);
    return i === -1 ? order.length : i;
  };
  return [...accounts].sort((a, b) => rank(a.cardType) - rank(b.cardType));
};
