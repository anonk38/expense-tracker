import type { Account, FeeRates, FeeRule } from '../types';

export type ProviderKey = 'bkash' | 'nagad' | 'rocket' | 'upay' | 'other';
export type MfsTxType = 'send' | 'cashout' | 'cashout_priyo' | 'cashout_ussd' | 'cashout_atm' | 'npsb';

export const PROVIDERS: { key: ProviderKey; label: string }[] = [
  { key: 'bkash', label: 'bKash' },
  { key: 'nagad', label: 'Nagad' },
  { key: 'rocket', label: 'Rocket' },
  { key: 'upay', label: 'Upay' },
  { key: 'other', label: 'Other mobile banking' }
];

export const TX_LABELS: Record<MfsTxType, string> = {
  send: 'Send Money',
  cashout: 'Cash Out (agent / app)',
  cashout_priyo: 'Cash Out (Priyo agent)',
  cashout_ussd: 'Cash Out (USSD)',
  cashout_atm: 'Cash Out (ATM)',
  npsb: 'NPSB / Bank transfer'
};

export const TX_TYPES_BY_PROVIDER: Record<ProviderKey, MfsTxType[]> = {
  bkash: ['send', 'cashout', 'cashout_priyo', 'cashout_atm', 'npsb'],
  nagad: ['send', 'cashout', 'cashout_ussd', 'npsb'],
  rocket: ['send', 'cashout', 'cashout_atm', 'npsb'],
  upay: ['send', 'cashout', 'cashout_atm', 'npsb'],
  other: ['send', 'cashout', 'npsb']
};

/**
 * Default rates based on published tariffs (they change over time, so every rate is editable in Settings).
 * percent: value is "% of the amount" (1.85 = Tk 18.50 per Tk 1,000).
 */
export const DEFAULT_FEE_RATES: FeeRates = {
  'bkash:send': { kind: 'flat', value: 5, freeUpTo: 50 },
  'bkash:cashout': { kind: 'percent', value: 1.85 },
  'bkash:cashout_priyo': { kind: 'percent', value: 1.395 },
  'bkash:cashout_atm': { kind: 'percent', value: 1.49 },
  'bkash:npsb': { kind: 'percent', value: 0.85 },

  'nagad:send': { kind: 'flat', value: 5 },
  'nagad:cashout': { kind: 'percent', value: 1.25 },
  'nagad:cashout_ussd': { kind: 'percent', value: 1.5 },
  'nagad:npsb': { kind: 'percent', value: 1.5 },

  'rocket:send': { kind: 'flat', value: 0 },
  'rocket:cashout': { kind: 'percent', value: 1.8 },
  'rocket:cashout_atm': { kind: 'percent', value: 0.9 },
  'rocket:npsb': { kind: 'percent', value: 0.85 },

  'upay:send': { kind: 'flat', value: 0 },
  'upay:cashout': { kind: 'percent', value: 1.4 },
  'upay:cashout_atm': { kind: 'percent', value: 0.8 },
  'upay:npsb': { kind: 'percent', value: 0.85 },

  'other:send': { kind: 'flat', value: 0 },
  'other:cashout': { kind: 'percent', value: 1.8 },
  'other:npsb': { kind: 'percent', value: 0.85 }
};

/** Merges saved rates with the defaults so every key always exists (and unknown keys are dropped). */
export const normalizeFeeRates = (saved?: unknown): FeeRates => {
  const src: Record<string, any> = saved && typeof saved === 'object' ? (saved as Record<string, any>) : {};
  const result: FeeRates = {};
  Object.keys(DEFAULT_FEE_RATES).forEach(key => {
    const def = DEFAULT_FEE_RATES[key];
    const s = src[key];
    const valid = s && (s.kind === 'percent' || s.kind === 'flat') && typeof s.value === 'number' && Number.isFinite(s.value) && s.value >= 0;
    const rule: FeeRule = valid ? { kind: s.kind, value: s.value } : { kind: def.kind, value: def.value };
    if (def.freeUpTo !== undefined) rule.freeUpTo = def.freeUpTo;
    result[key] = rule;
  });
  return result;
};

export const detectProvider = (account: Pick<Account, 'name' | 'bankName'>): ProviderKey => {
  const text = `${account.bankName} ${account.name}`.toLowerCase();
  if (text.includes('bkash') || text.includes('বিকাশ')) return 'bkash';
  if (text.includes('nagad') || text.includes('নগদ')) return 'nagad';
  if (text.includes('rocket') || text.includes('রকেট')) return 'rocket';
  if (text.includes('upay') || text.includes('উপায়')) return 'upay';
  return 'other';
};

export const calcFee = (rule: FeeRule | undefined, amount: number): number => {
  if (!rule || !Number.isFinite(amount) || amount <= 0) return 0;
  if (rule.freeUpTo !== undefined && amount <= rule.freeUpTo) return 0;
  const fee = rule.kind === 'percent' ? (amount * rule.value) / 100 : rule.value;
  return Math.round(fee * 100) / 100;
};

export const describeRule = (rule: FeeRule | undefined, currency: string): string => {
  if (!rule) return '';
  if (rule.kind === 'percent') {
    const perThousand = Math.round(rule.value * 10 * 100) / 100;
    return `${rule.value}% (${currency}${perThousand} per ${currency}1,000)`;
  }
  return rule.value === 0 ? 'free' : `${currency}${rule.value} per transaction`;
};
