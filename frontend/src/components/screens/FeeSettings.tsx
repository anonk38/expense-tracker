import React from 'react';
import { Smartphone, RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  PROVIDERS, TX_LABELS, TX_TYPES_BY_PROVIDER, DEFAULT_FEE_RATES, normalizeFeeRates
} from '../../utils/mobileFees';
import type { FeeKind } from '../../types';

/** Lets the user edit the mobile banking charge rates (bKash, Nagad, Rocket...). */
export const FeeSettings: React.FC = () => {
  const { settings, setFeeRates } = useApp();
  const rates = normalizeFeeRates(settings.feeRates);
  const currency = settings.currency || '৳';

  const update = (key: string, patch: Partial<{ kind: FeeKind; value: number }>) => {
    setFeeRates({ ...rates, [key]: { ...rates[key], ...patch } });
  };

  return (
    <div className="p-4 sm:p-6 rounded-2xl glass-card border border-theme space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center space-x-2">
          <Smartphone className="w-5 h-5 text-[#EA3B35]" />
          <div>
            <h3 className="text-base font-bold text-primary-var">Mobile Banking Charges</h3>
            <p className="text-xs text-secondary-var mt-0.5">
              Used to add the Send Money / Cash Out / NPSB charge automatically. Operators change their rates from time to time,
              so check your provider's current tariff and edit the numbers here.
            </p>
          </div>
        </div>
        <button
          onClick={() => setFeeRates(DEFAULT_FEE_RATES)}
          className="shrink-0 py-2 px-3 rounded-xl glass-btn-secondary text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
          title="Restore default rates"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Defaults</span>
        </button>
      </div>

      <div className="space-y-4">
        {PROVIDERS.map(p => (
          <div key={p.key} className="space-y-2">
            <div className="text-sm font-bold text-primary-var">{p.label}</div>
            <div className="space-y-2">
              {TX_TYPES_BY_PROVIDER[p.key].map(t => {
                const key = `${p.key}:${t}`;
                const rule = rates[key];
                return (
                  <div key={key} className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b border-theme last:border-0">
                    <span className="text-xs text-secondary-var min-w-[9rem]">{TX_LABELS[t]}</span>
                    <div className="flex items-center space-x-2">
                      <select
                        value={rule.kind}
                        onChange={(e) => update(key, { kind: e.target.value as FeeKind })}
                        className="glass-input rounded-lg px-2 py-1.5 text-xs focus:outline-none"
                      >
                        <option value="percent">% of amount</option>
                        <option value="flat">{currency} per transaction</option>
                      </select>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        inputMode="decimal"
                        value={rule.value}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          update(key, { value: Number.isFinite(v) && v >= 0 ? v : 0 });
                        }}
                        className="w-24 glass-input rounded-lg px-2 py-1.5 text-xs text-right font-mono focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
