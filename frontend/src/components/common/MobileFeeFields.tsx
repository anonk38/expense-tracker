import React, { useEffect, useMemo, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Account } from '../../types';
import {
  PROVIDERS, TX_LABELS, TX_TYPES_BY_PROVIDER, calcFee, describeRule, detectProvider, normalizeFeeRates
} from '../../utils/mobileFees';
import type { MfsTxType, ProviderKey } from '../../utils/mobileFees';

export interface MobileFeeState {
  provider: ProviderKey | null;
  providerLabel: string;
  txType: MfsTxType | 'none';
  setTxType: (t: MfsTxType | 'none') => void;
  override: string | null;
  setOverride: (v: string | null) => void;
  fee: number;
  computed: number;
  ruleText: string;
  title: string; // e.g. "bKash Cash Out (agent / app) charge"
  reset: () => void;
}

/** Works out the charge for a mobile banking wallet. The user can still overwrite the amount. */
export const useMobileFee = (wallet: Account | undefined, amount: number): MobileFeeState => {
  const { settings } = useApp();
  const rates = useMemo(() => normalizeFeeRates(settings.feeRates), [settings.feeRates]);
  const currency = settings.currency || '৳';
  // A "Mobile Banking" wallet always qualifies; any other wallet qualifies when its name or provider is bKash / Nagad / Rocket / Upay.
  const detected = wallet ? detectProvider(wallet) : null;
  const provider: ProviderKey | null = wallet
    ? wallet.cardType === 'mobile'
      ? detected
      : detected !== 'other'
        ? detected
        : null
    : null;

  const [txType, setTxTypeState] = useState<MfsTxType | 'none'>('none');
  const [override, setOverride] = useState<string | null>(null);

  const walletId = wallet?.id;
  useEffect(() => {
    setTxTypeState('none');
    setOverride(null);
  }, [walletId]);

  const rule = provider && txType !== 'none' ? rates[`${provider}:${txType}`] : undefined;
  const computed = calcFee(rule, amount);
  const parsedOverride = override !== null && override.trim() !== '' ? parseFloat(override) : NaN;
  const fee = rule ? (Number.isFinite(parsedOverride) && parsedOverride >= 0 ? parsedOverride : computed) : 0;
  const providerLabel = provider ? PROVIDERS.find(p => p.key === provider)?.label || 'Mobile banking' : '';

  return {
    provider,
    providerLabel: provider === 'other' ? (wallet?.name || 'Mobile banking') : providerLabel,
    txType,
    setTxType: (t) => {
      setTxTypeState(t);
      setOverride(null);
    },
    override,
    setOverride,
    fee,
    computed,
    ruleText: describeRule(rule, currency),
    title: txType !== 'none' ? `${provider === 'other' ? wallet?.name : providerLabel} ${TX_LABELS[txType]} charge` : '',
    reset: () => {
      setTxTypeState('none');
      setOverride(null);
    }
  };
};

/** The "Mobile banking charge" box shown inside the transaction and transfer forms. */
export const MobileFeeFields: React.FC<{ mf: MobileFeeState; amount: number; editMode?: boolean }> = ({ mf, amount, editMode }) => {
  const { settings } = useApp();
  const currency = settings.currency || '৳';
  if (!mf.provider) return null;

  const types = TX_TYPES_BY_PROVIDER[mf.provider];

  return (
    <div className="p-3 rounded-xl glass-card border border-theme space-y-2.5">
      <label className="text-xs font-semibold text-secondary-var flex items-center space-x-1.5">
        <Smartphone className="w-3.5 h-3.5 text-[#EA3B35]" />
        <span>
          {editMode
            ? `${mf.providerLabel}: add the charge for this transaction (saved as a separate expense)`
            : `${mf.providerLabel} transaction type (adds the charge automatically)`}
        </span>
      </label>

      <select
        value={mf.txType}
        onChange={(e) => mf.setTxType(e.target.value as MfsTxType | 'none')}
        className="w-full glass-input rounded-xl px-3 py-2.5 text-sm text-primary-var focus:outline-none"
      >
        <option value="none">No charge (normal payment)</option>
        {types.map(t => (
          <option key={t} value={t}>{TX_LABELS[t]}</option>
        ))}
      </select>

      {mf.txType !== 'none' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <label className="text-xs font-medium text-secondary-var">Charge ({currency})</label>
            <input
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              value={mf.override !== null ? mf.override : String(mf.computed)}
              onChange={(e) => mf.setOverride(e.target.value)}
              className="w-32 glass-input rounded-xl px-3 py-2 text-sm text-right font-mono focus:outline-none"
            />
          </div>
          <p className="text-[11px] text-secondary-var">
            Rate: {mf.ruleText}. Saved as a separate expense in "Fees & Charges". You can change the amount if your charge was different.
          </p>
          {amount > 0 && (
            <p className="text-[11px] font-semibold text-primary-var">
              Total leaving the wallet: {currency}{(amount + mf.fee).toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
