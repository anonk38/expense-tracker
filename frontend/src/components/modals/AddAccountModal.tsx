import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Account, AccountType } from '../../types';
import { X, Wallet, Palette, Smartphone, Save, Sparkles } from 'lucide-react';
import { WALLET_TYPES, MOBILE_BANKING_PRESETS, BANK_SUGGESTIONS, COLOR_PRESETS } from '../../utils/walletTypes';
import { CARD_THEMES, CLASSIC_THEME_ID, DEFAULT_THEME_FOR_TYPE, hint } from '../../utils/cardThemes';
import { WalletCardFace, ThemePicker } from '../common/WalletCard';

/** One form for both "Create wallet" and "Edit wallet". */
const AccountForm: React.FC<{ account: Account | null }> = ({ account }) => {
  const { addAccount, updateAccount, setIsAddAccountOpen, setAccountToEdit, settings } = useApp();
  const isEdit = account !== null;

  const [name, setName] = useState<string>(account?.name ?? '');
  const [bankName, setBankName] = useState<string>(account?.bankName ?? '');
  const [cardType, setCardType] = useState<AccountType>(account?.cardType ?? 'bank');
  const [balance, setBalance] = useState<string>(String(account ? account.currentBalance : 0));
  const [colorHex, setColorHex] = useState<string>(account?.colorHex ?? '#3B82F6');
  const [isExcluded, setIsExcluded] = useState<boolean>(account?.isExcluded ?? false);
  // card design: old wallets keep their plain colour ("classic"); new wallets start with a design that suits the type
  const [theme, setTheme] = useState<string>(account ? account.theme ?? CLASSIC_THEME_ID : DEFAULT_THEME_FOR_TYPE.bank);
  const [themeTouched, setThemeTouched] = useState<boolean>(isEdit);
  const [cardLast4, setCardLast4] = useState<string>(account?.cardLast4 ?? '');

  const currency = settings.currency || '৳';

  const close = () => {
    setIsAddAccountOpen(false);
    setAccountToEdit(null);
  };

  const applyPreset = (preset: { name: string; color: string }) => {
    const previousPresetNames = MOBILE_BANKING_PRESETS.map(p => p.name);
    if (!name.trim() || previousPresetNames.includes(name.trim())) setName(preset.name);
    setBankName(preset.name);
    setColorHex(preset.color);
    const suggested = hint(preset.name);
    if (suggested && !themeTouched) setTheme(suggested);
  };

  const changeType = (type: AccountType) => {
    setCardType(type);
    if (!themeTouched) setTheme(hint(bankName) ?? DEFAULT_THEME_FOR_TYPE[type]);
  };

  const changeBank = (value: string) => {
    setBankName(value);
    const suggested = hint(value);
    if (suggested && !themeTouched) setTheme(suggested);
  };

  const pickTheme = (id: string) => {
    setTheme(id);
    setThemeTouched(true);
  };

  // wallet colour used for small badges elsewhere follows the chosen design
  const chosen = CARD_THEMES.find(t => t.id === theme);
  const finalColor = chosen ? chosen.via ?? chosen.from : colorHex;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsed = parseFloat(balance);
    const amount = Number.isFinite(parsed) ? parsed : 0;

    if (account) {
      updateAccount(account.id, {
        name: name.trim(),
        bankName: bankName.trim() || 'Personal',
        cardType,
        colorHex: finalColor,
        theme: chosen ? chosen.id : undefined,
        cardLast4: cardLast4 || undefined,
        isExcluded,
        currentBalance: amount
      });
    } else {
      addAccount({
        name: name.trim(),
        bankName: bankName.trim() || 'Personal',
        cardType,
        startingBalance: amount,
        colorHex: finalColor,
        theme: chosen ? chosen.id : undefined,
        cardLast4: cardLast4 || undefined,
        isExcluded
      });
    }
    close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4 select-none">
      <div className="w-full max-w-md rounded-2xl glass-modal border border-theme p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between pb-1 border-b border-theme">
          <h3 className="text-base font-bold text-primary-var flex items-center space-x-2">
            <Wallet className="w-5 h-5 text-[#EA3B35]" />
            <span>{isEdit ? 'Edit Wallet' : 'Create New Wallet / Card'}</span>
          </h3>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="p-1.5 rounded-xl text-secondary-var hover:text-primary-var glass-btn-secondary transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <WalletCardFace
            account={{ name, bankName: bankName || 'Personal', cardType, colorHex: finalColor, theme: chosen ? chosen.id : undefined, cardLast4 }}
            balanceText={`${currency}${(Number.isFinite(parseFloat(balance)) ? parseFloat(balance) : 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            negative={parseFloat(balance) < 0}
          />

          <div className="space-y-1">
            <label className="text-xs font-medium text-secondary-var">Account Type</label>
            <select
              value={cardType}
              onChange={(e) => changeType(e.target.value as AccountType)}
              className="w-full glass-input rounded-xl px-3 py-2.5 text-sm text-primary-var focus:outline-none"
            >
              {WALLET_TYPES.map(t => (
                <option key={t.type} value={t.type}>{t.label}</option>
              ))}
            </select>
          </div>

          {cardType === 'mobile' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-secondary-var flex items-center space-x-1">
                <Smartphone className="w-3.5 h-3.5 text-[#EA3B35]" />
                <span>Quick pick</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {MOBILE_BANKING_PRESETS.map(p => (
                  <button
                    type="button"
                    key={p.name}
                    onClick={() => applyPreset(p)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer shadow-sm"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-medium text-secondary-var">Wallet / Account Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={cardType === 'mobile' ? 'e.g. bKash Personal' : 'e.g. Main Payroll, Cash, DPS'}
              className="w-full glass-input rounded-xl px-4 py-2.5 text-sm text-primary-var focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-secondary-var">Bank / Provider</label>
            <input
              type="text"
              list="bank-suggestions"
              value={bankName}
              onChange={(e) => changeBank(e.target.value)}
              placeholder={cardType === 'mobile' ? 'e.g. bKash, Nagad, Rocket' : 'e.g. Dutch-Bangla Bank, Cash'}
              className="w-full glass-input rounded-xl px-4 py-2.5 text-sm text-primary-var focus:outline-none"
            />
            <datalist id="bank-suggestions">
              {BANK_SUGGESTIONS.map(b => (
                <option key={b} value={b} />
              ))}
              {MOBILE_BANKING_PRESETS.map(p => (
                <option key={p.name} value={p.name} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-secondary-var">
              {isEdit ? `Current Balance (${currency})` : `Initial Starting Balance (${currency})`}
            </label>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              placeholder="0.00"
              className="w-full glass-input rounded-xl px-4 py-2.5 text-sm text-primary-var font-mono focus:outline-none"
            />
            {isEdit && (
              <p className="text-[11px] text-secondary-var">
                Changing the balance does not add a transaction. It corrects the wallet's opening balance.
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-secondary-var">Card tag <span className="font-normal">(optional, last 4 digits)</span></label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={cardLast4}
              onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="1234"
              className="w-full glass-input rounded-xl px-4 py-2.5 text-sm text-primary-var font-mono tracking-widest focus:outline-none"
            />
            <p className="text-[11px] text-secondary-var">Helps you tell similar cards apart. Never type the full card number.</p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-secondary-var flex items-center space-x-1">
              <Sparkles className="w-3.5 h-3.5 text-[#EA3B35]" />
              <span>Card design</span>
            </label>
            <div className="max-h-72 overflow-y-auto pr-1 -mr-1 rounded-xl">
              <ThemePicker
                value={chosen ? chosen.id : CLASSIC_THEME_ID}
                onChange={pickTheme}
                sample={{ name: name || 'My wallet', bankName: bankName || 'Personal', cardType, colorHex, cardLast4 }}
              />
            </div>
          </div>

          {!chosen && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-secondary-var flex items-center space-x-1">
                <Palette className="w-3.5 h-3.5 text-[#EA3B35]" />
                <span>Colour</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_PRESETS.map(hex => (
                  <button
                    type="button"
                    key={hex}
                    onClick={() => setColorHex(hex)}
                    aria-label={`Color ${hex}`}
                    className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                      colorHex.toLowerCase() === hex.toLowerCase() ? 'border-primary-var scale-110 shadow-md' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <label className="flex items-center space-x-1.5 text-[11px] text-secondary-var cursor-pointer">
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(colorHex) ? colorHex : '#3B82F6'}
                    onChange={(e) => setColorHex(e.target.value)}
                    className="w-7 h-7 rounded-full border border-theme bg-transparent p-0 cursor-pointer"
                  />
                  <span>Custom</span>
                </label>
              </div>
            </div>
          )}

          <div className="flex items-center space-x-2 pt-1">
            <input
              type="checkbox"
              id="isExcludedCheck"
              checked={isExcluded}
              onChange={(e) => setIsExcluded(e.target.checked)}
              className="w-4 h-4 rounded bg-sub-surface border-theme text-[#EA3B35] focus:ring-0 cursor-pointer"
            />
            <label htmlFor="isExcludedCheck" className="text-xs text-secondary-var cursor-pointer">
              Exclude wallet from Primary Net Balance total
            </label>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg w-full"
          >
            {isEdit && <Save className="w-4 h-4" />}
            <span>{isEdit ? 'Save Changes' : 'Create Wallet Card'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

export const AddAccountModal: React.FC = () => {
  const { isAddAccountOpen, accountToEdit } = useApp();
  if (!isAddAccountOpen && !accountToEdit) return null;
  return <AccountForm key={accountToEdit ? accountToEdit.id : 'new'} account={accountToEdit} />;
};
