import React, { useId } from 'react';
import { Check, Wifi, Wallet, Landmark, Smartphone, Banknote, CalendarClock, CreditCard, PiggyBank, TrendingUp } from 'lucide-react';
import type { Account } from '../../types';
import {
  CARD_THEMES, CLASSIC_THEME_ID, resolveTheme, themeGradient, shade
} from '../../utils/cardThemes';
import type { CardPattern } from '../../utils/cardThemes';

export const typeIcon = (type: string) => {
  switch (type) {
    case 'cash': return Banknote;
    case 'bank': return Landmark;
    case 'mobile': return Smartphone;
    case 'dps': return CalendarClock;
    case 'credit': return CreditCard;
    case 'savings': return PiggyBank;
    case 'investment': return TrendingUp;
    default: return Wallet;
  }
};

/** Decorative vector pattern drawn over the gradient. */
const PatternLayer: React.FC<{ pattern: CardPattern; color: string }> = ({ pattern, color }) => {
  const id = useId().replace(/:/g, '');
  if (pattern === 'none') return null;
  const svgProps = {
    className: 'absolute inset-0 w-full h-full pointer-events-none',
    viewBox: '0 0 340 200',
    preserveAspectRatio: 'xMidYMid slice',
    'aria-hidden': true
  } as const;

  if (pattern === 'waves') {
    return (
      <svg {...svgProps}>
        <path d="M0 150 C 60 120, 110 180, 170 150 S 280 110, 340 140 V200 H0 Z" fill={color} opacity="0.10" />
        <path d="M0 172 C 70 142, 120 196, 190 168 S 290 136, 340 162 V200 H0 Z" fill={color} opacity="0.10" />
        <path d="M0 58 C 80 18, 140 90, 220 50 S 310 8, 340 38" stroke={color} strokeOpacity="0.2" fill="none" strokeWidth="1.2" />
        <path d="M0 74 C 80 34, 140 106, 220 66 S 310 24, 340 54" stroke={color} strokeOpacity="0.12" fill="none" strokeWidth="1.2" />
      </svg>
    );
  }
  if (pattern === 'dots') {
    return (
      <svg {...svgProps}>
        <defs>
          <pattern id={id} width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="2.5" cy="2.5" r="1.4" fill={color} />
          </pattern>
        </defs>
        <rect width="340" height="200" fill={`url(#${id})`} opacity="0.22" />
      </svg>
    );
  }
  if (pattern === 'grid') {
    return (
      <svg {...svgProps}>
        <defs>
          <pattern id={id} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M24 0H0V24" fill="none" stroke={color} strokeWidth="0.8" />
          </pattern>
        </defs>
        <rect width="340" height="200" fill={`url(#${id})`} opacity="0.16" />
      </svg>
    );
  }
  if (pattern === 'rings') {
    return (
      <svg {...svgProps}>
        {[40, 70, 100, 130, 160].map(r => (
          <circle key={r} cx="300" cy="-10" r={r} fill="none" stroke={color} strokeOpacity="0.16" strokeWidth="1.2" />
        ))}
        {[30, 60, 90].map(r => (
          <circle key={`b${r}`} cx="20" cy="215" r={r} fill="none" stroke={color} strokeOpacity="0.12" strokeWidth="1.2" />
        ))}
      </svg>
    );
  }
  if (pattern === 'diagonal') {
    return (
      <svg {...svgProps}>
        <defs>
          <pattern id={id} width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <rect width="1.4" height="11" fill={color} />
          </pattern>
        </defs>
        <rect width="340" height="200" fill={`url(#${id})`} opacity="0.14" />
      </svg>
    );
  }
  if (pattern === 'topo') {
    return (
      <svg {...svgProps}>
        {[14, 26, 38, 50, 62].map(r => (
          <ellipse key={r} cx="262" cy="64" rx={r * 1.5} ry={r} transform="rotate(-18 262 64)" fill="none" stroke={color} strokeOpacity="0.18" strokeWidth="1.1" />
        ))}
        {[12, 24, 36].map(r => (
          <ellipse key={`b${r}`} cx="52" cy="170" rx={r * 1.6} ry={r} transform="rotate(12 52 170)" fill="none" stroke={color} strokeOpacity="0.14" strokeWidth="1.1" />
        ))}
      </svg>
    );
  }
  // burst: rays from the top-right corner
  return (
    <svg {...svgProps}>
      {Array.from({ length: 16 }, (_, i) => {
        const a = (Math.PI / 2) * (i / 15) + Math.PI / 2;
        return (
          <line
            key={i}
            x1="330" y1="10"
            x2={330 + Math.cos(a) * 340} y2={10 + Math.sin(a) * 340}
            stroke={color} strokeOpacity={i % 2 ? 0.1 : 0.18} strokeWidth="1.2"
          />
        );
      })}
    </svg>
  );
};

export type CardFaceAccount = Pick<Account, 'name' | 'bankName' | 'cardType' | 'colorHex' | 'theme' | 'cardLast4'>;

interface FaceProps {
  account: CardFaceAccount;
  /** Already formatted balance text (so privacy mode "••••" is respected by the caller). Omit to hide the balance row. */
  balanceText?: string;
  negative?: boolean;
  compact?: boolean;
}

/** The themed card picture of a wallet. */
const WalletCardFaceBase: React.FC<FaceProps> = ({ account, balanceText, negative, compact }) => {
  const theme = resolveTheme(account);
  const Icon = typeIcon(account.cardType);
  const fg = theme.dark ? '#ffffff' : '#0f172a';
  const sub = theme.dark ? 'rgba(255,255,255,0.74)' : 'rgba(15,23,42,0.62)';
  const showChip = theme.kind === 'card';

  return (
    <div
      className="wallet-face relative overflow-hidden"
      style={{
        background: themeGradient(theme),
        color: fg,
        aspectRatio: compact ? '2 / 1' : '1.7 / 1',
        borderRadius: compact ? 14 : 20,
        boxShadow: `0 ${compact ? 6 : 14}px ${compact ? 14 : 30}px -${compact ? 6 : 12}px ${shade(theme.to, -0.1)}aa, inset 0 1px 0 rgba(255,255,255,0.35)`
      }}
    >
      <PatternLayer pattern={theme.pattern} color={theme.dark ? '#ffffff' : '#0f172a'} />
      <div className="wallet-gloss" />

      <div className={`relative z-10 h-full flex flex-col justify-between ${compact ? 'p-2.5' : 'p-4 sm:p-5'}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div
              className={`font-bold uppercase truncate ${compact ? 'text-[8px] tracking-wider' : 'text-[11px] tracking-[0.16em]'}`}
              style={{ color: sub }}
            >
              {account.bankName || 'Personal'}
            </div>
            <div className={`font-extrabold truncate ${compact ? 'text-[11px] leading-tight' : 'text-base sm:text-lg leading-tight mt-0.5'}`}>
              {account.name || 'My wallet'}
            </div>
          </div>
          {theme.kind === 'card' ? (
            <Wifi className={`${compact ? 'w-3 h-3' : 'w-5 h-5'} rotate-90 shrink-0`} style={{ color: sub }} />
          ) : (
            <span
              className={`shrink-0 rounded-xl flex items-center justify-center ${compact ? 'w-5 h-5' : 'w-9 h-9'}`}
              style={{ background: theme.dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.1)' }}
            >
              <Icon className={compact ? 'w-3 h-3' : 'w-[18px] h-[18px]'} />
            </span>
          )}
        </div>

        {showChip && (
          <div
            className={`${compact ? 'w-6 h-[18px] rounded' : 'w-10 h-7 rounded-md'} relative overflow-hidden`}
            style={{
              background: 'linear-gradient(135deg,#f7e9ae 0%,#caa634 52%,#f2dd84 100%)',
              boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.25)'
            }}
          >
            <span className="absolute left-0 right-0 top-1/2 h-px bg-black/25" />
            <span className="absolute top-0 bottom-0 left-1/3 w-px bg-black/20" />
            <span className="absolute top-0 bottom-0 left-2/3 w-px bg-black/20" />
          </div>
        )}

        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            {account.cardLast4 && (
              <div className={`font-mono tracking-[0.18em] ${compact ? 'text-[8px]' : 'text-xs mb-0.5'}`} style={{ color: sub }}>
                •••• {account.cardLast4}
              </div>
            )}
            {balanceText !== undefined && (
              <div
                className={`font-extrabold tabular-nums truncate ${compact ? 'text-xs' : 'text-xl sm:text-2xl'}`}
                style={{ color: negative ? (theme.dark ? '#fecaca' : '#b91c1c') : fg }}
              >
                {balanceText}
              </div>
            )}
          </div>
          <Icon className={`${compact ? 'w-3 h-3' : 'w-5 h-5'} shrink-0 opacity-70`} />
        </div>
      </div>
    </div>
  );
};

/** Memoised: a card only repaints when its own wallet or balance text changes. */
export const WalletCardFace = React.memo(WalletCardFaceBase);

interface PickerProps {
  value: string;                 // theme id, or 'classic'
  onChange: (id: string) => void;
  sample: CardFaceAccount;
}

/** Gallery of card designs; the chosen one is outlined. */
export const ThemePicker: React.FC<PickerProps> = ({ value, onChange, sample }) => {
  const groups = Array.from(new Set(CARD_THEMES.map(t => t.group)));

  const option = (id: string, label: string, theme: string | undefined) => {
    const selected = value === id;
    return (
      <button
        type="button"
        key={id}
        onClick={() => onChange(id)}
        aria-pressed={selected}
        aria-label={`Card design ${label}`}
        className={`relative text-left rounded-2xl p-1 transition-all cursor-pointer ${
          selected ? 'ring-2 ring-[#EA3B35] bg-[#EA3B35]/10' : 'ring-1 ring-transparent hover:ring-[#EA3B35]/40'
        }`}
      >
        <WalletCardFace account={{ ...sample, theme }} compact />
        <div className="px-1 pt-1.5 pb-0.5 text-[11px] font-semibold text-primary-var truncate">{label}</div>
        {selected && (
          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#EA3B35] text-white flex items-center justify-center shadow">
            <Check className="w-3 h-3" />
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-secondary-var mb-1.5">Your colour</div>
        <div className="grid grid-cols-2 gap-2">{option(CLASSIC_THEME_ID, 'Classic colour', undefined)}</div>
      </div>
      {groups.map(g => (
        <div key={g}>
          <div className="text-[11px] font-bold uppercase tracking-wider text-secondary-var mb-1.5">{g}</div>
          <div className="grid grid-cols-2 gap-2">
            {CARD_THEMES.filter(t => t.group === g).map(t => option(t.id, t.name, t.id))}
          </div>
        </div>
      ))}
    </div>
  );
};
