import type { Account, AccountType } from '../types';

/**
 * Wallet card designs. Every design is drawn with gradients and vector patterns (no pictures, no logos),
 * so it stays sharp on every screen and needs no extra downloads.
 * The colours of the "inspired" designs only echo the general look of common cards and wallets in Bangladesh;
 * they are not official brand artwork.
 */
export type CardPattern = 'none' | 'waves' | 'dots' | 'grid' | 'rings' | 'diagonal' | 'topo' | 'burst';
export type CardKind = 'card' | 'wallet' | 'plain';

export interface CardTheme {
  id: string;
  name: string;
  group: 'Premium cards' | 'Mobile wallets' | 'Everyday';
  kind: CardKind;        // card = bank card with chip, wallet = app-style wallet, plain = simple
  from: string;          // gradient start
  via?: string;          // optional middle colour
  to: string;            // gradient end
  dark: boolean;         // true = light text on a dark card
  pattern: CardPattern;
  accent: string;        // swatch / highlight colour
}

export const CARD_THEMES: CardTheme[] = [
  // ---- premium bank / credit card looks
  { id: 'midnight', name: 'Midnight Black', group: 'Premium cards', kind: 'card', from: '#16161a', via: '#26262d', to: '#0a0a0c', dark: true, pattern: 'waves', accent: '#D4AF37' },
  { id: 'platinum', name: 'Platinum', group: 'Premium cards', kind: 'card', from: '#e8ebf0', via: '#c9ced8', to: '#9aa3b2', dark: false, pattern: 'diagonal', accent: '#64748b' },
  { id: 'gold', name: 'Royal Gold', group: 'Premium cards', kind: 'card', from: '#f6d365', via: '#d9a441', to: '#9a6b1c', dark: false, pattern: 'rings', accent: '#7c4a03' },
  { id: 'crimson', name: 'Crimson', group: 'Premium cards', kind: 'card', from: '#e0313b', via: '#b3161f', to: '#6e0b14', dark: true, pattern: 'waves', accent: '#ff8a8a' },
  { id: 'sapphire', name: 'Sapphire', group: 'Premium cards', kind: 'card', from: '#2563eb', via: '#1e40af', to: '#0b1f5c', dark: true, pattern: 'topo', accent: '#93c5fd' },
  { id: 'ocean', name: 'Ocean Teal', group: 'Premium cards', kind: 'card', from: '#06b6d4', via: '#0e7490', to: '#134e4a', dark: true, pattern: 'waves', accent: '#99f6e4' },
  { id: 'emerald', name: 'Emerald', group: 'Premium cards', kind: 'card', from: '#10b981', via: '#047857', to: '#064e3b', dark: true, pattern: 'topo', accent: '#a7f3d0' },
  { id: 'violet', name: 'Violet Night', group: 'Premium cards', kind: 'card', from: '#8b5cf6', via: '#6d28d9', to: '#2e1065', dark: true, pattern: 'rings', accent: '#ddd6fe' },
  { id: 'sunset', name: 'Sunset', group: 'Premium cards', kind: 'card', from: '#fb923c', via: '#ef4444', to: '#9f1239', dark: true, pattern: 'burst', accent: '#fed7aa' },
  { id: 'rose', name: 'Rose Quartz', group: 'Premium cards', kind: 'card', from: '#fbcfe8', via: '#f472b6', to: '#be185d', dark: false, pattern: 'dots', accent: '#9d174d' },
  { id: 'graphite', name: 'Graphite', group: 'Premium cards', kind: 'card', from: '#475569', via: '#334155', to: '#0f172a', dark: true, pattern: 'grid', accent: '#cbd5e1' },
  { id: 'forest', name: 'Forest', group: 'Premium cards', kind: 'card', from: '#4d7c0f', via: '#365314', to: '#1a2e05', dark: true, pattern: 'diagonal', accent: '#d9f99d' },

  // ---- mobile wallet looks (colours only echo the apps' general feel)
  { id: 'magenta', name: 'Magenta Wave', group: 'Mobile wallets', kind: 'wallet', from: '#f0307f', via: '#e2136e', to: '#9d0b52', dark: true, pattern: 'waves', accent: '#ffd0e6' },
  { id: 'flame', name: 'Flame Orange', group: 'Mobile wallets', kind: 'wallet', from: '#ffb347', via: '#f6921e', to: '#d9480f', dark: true, pattern: 'burst', accent: '#fff1d6' },
  { id: 'royal', name: 'Royal Purple', group: 'Mobile wallets', kind: 'wallet', from: '#b25bc0', via: '#8c3494', to: '#4c1458', dark: true, pattern: 'rings', accent: '#f0d4f5' },
  { id: 'leaf', name: 'Leaf Green', group: 'Mobile wallets', kind: 'wallet', from: '#2fd27a', via: '#00a859', to: '#006b3a', dark: true, pattern: 'dots', accent: '#d1fae5' },
  { id: 'skyblue', name: 'Sky Blue', group: 'Mobile wallets', kind: 'wallet', from: '#38bdf8', via: '#0284c7', to: '#0c4a6e', dark: true, pattern: 'waves', accent: '#e0f2fe' },

  // ---- everyday
  { id: 'banknote', name: 'Banknote', group: 'Everyday', kind: 'plain', from: '#86efac', via: '#34a46a', to: '#166534', dark: true, pattern: 'rings', accent: '#dcfce7' },
  { id: 'vault', name: 'Vault', group: 'Everyday', kind: 'plain', from: '#64748b', via: '#3b4a60', to: '#1e293b', dark: true, pattern: 'grid', accent: '#e2e8f0' },
  { id: 'paper', name: 'Clean White', group: 'Everyday', kind: 'plain', from: '#ffffff', via: '#f1f5f9', to: '#dbe3ee', dark: false, pattern: 'dots', accent: '#475569' }
];

export const CLASSIC_THEME_ID = 'classic';

/** Which design suits which wallet type when the user has not picked one yet. */
export const DEFAULT_THEME_FOR_TYPE: Record<AccountType, string> = {
  bank: 'sapphire',
  mobile: 'magenta',
  cash: 'banknote',
  dps: 'vault',
  savings: 'emerald',
  investment: 'violet',
  credit: 'midnight'
};

/** Quick matches between well-known provider names and a design (typed names are matched loosely). */
export const PROVIDER_THEME_HINTS: { match: RegExp; theme: string }[] = [
  { match: /bkash|বিকাশ/i, theme: 'magenta' },
  { match: /nagad|নগদ/i, theme: 'flame' },
  { match: /rocket|রকেট/i, theme: 'royal' },
  { match: /upay/i, theme: 'leaf' }
];

export const hint = (text: string): string | null => {
  const hit = PROVIDER_THEME_HINTS.find(h => h.match.test(text));
  return hit ? hit.theme : null;
};

const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));

/** Lightens (amount > 0) or darkens (amount < 0) a #RRGGBB colour. */
export const shade = (hex: string, amount: number): string => {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const t = amount < 0 ? 0 : 255;
  const p = Math.abs(amount);
  return `#${[r, g, b].map(c => clamp(c + (t - c) * p).toString(16).padStart(2, '0')).join('')}`;
};

const isLight = (hex: string): boolean => {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 170;
};

/** The design to draw for a wallet. Old wallets (no theme saved) keep their own colour as a "Classic" design. */
export const resolveTheme = (account: Pick<Account, 'theme' | 'colorHex' | 'cardType'>): CardTheme => {
  const found = CARD_THEMES.find(t => t.id === account.theme);
  if (found) return found;
  const base = /^#[0-9a-fA-F]{6}$/.test(account.colorHex) ? account.colorHex : '#3B82F6';
  return {
    id: CLASSIC_THEME_ID,
    name: 'Classic colour',
    group: 'Everyday',
    kind: account.cardType === 'credit' || account.cardType === 'bank' ? 'card' : 'plain',
    from: shade(base, 0.18),
    via: base,
    to: shade(base, -0.42),
    dark: !isLight(base),
    pattern: 'waves',
    accent: shade(base, 0.6)
  };
};

export const themeGradient = (t: CardTheme): string =>
  `linear-gradient(135deg, ${t.from} 0%, ${t.via ?? t.from} 48%, ${t.to} 100%)`;
