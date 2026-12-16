import React from 'react';
import { useApp } from '../../context/AppContext';
import {
  Wallet, Plus, ArrowRightLeft, CreditCard, Landmark, PiggyBank, Banknote, Trash2, EyeOff, CheckCircle2,
  Smartphone, CalendarClock, TrendingUp, Pencil, ChevronUp, ChevronDown
} from 'lucide-react';
import { getTypeInfo } from '../../utils/walletTypes';

const getAccountIcon = (type: string) => {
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

export const AccountsScreen: React.FC = () => {
  const {
    accounts,
    deleteAccount,
    settings,
    walletGroupOrder,
    moveAccount,
    moveWalletGroup,
    setAccountToEdit,
    setIsAddAccountOpen,
    setIsTransferOpen,
    requestDeleteConfirmation,
    setSelectedAccountForDetails
  } = useApp();

  const currency = settings.currency || '৳';
  const formatAmount = (num: number) => {
    if (settings.hideBalance) return '••••';
    return `${currency}${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const includedAccounts = accounts.filter(a => !a.isExcluded);
  const totalNetBalance = includedAccounts.reduce((sum, a) => sum + a.currentBalance, 0);

  // Sections that actually contain wallets, in the user's chosen order
  const groups = walletGroupOrder
    .map(type => ({ type, items: accounts.filter(a => a.cardType === type) }))
    .filter(g => g.items.length > 0);

  // Wallets with an unknown type (e.g. imported from another app) still get shown
  const knownTypes = new Set<string>(walletGroupOrder);
  const strays = accounts.filter(a => !knownTypes.has(a.cardType));

  const iconButton =
    'p-1.5 rounded-lg text-secondary-var hover:text-primary-var hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default';

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner & Net Worth Overview */}
      <div className="p-4 sm:p-6 rounded-2xl glass-card border border-theme flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-secondary-var uppercase tracking-wider">Primary Net Cash Flow Balance</span>
          <div className="text-3xl font-extrabold text-primary-var tracking-tight mt-1">{formatAmount(totalNetBalance)}</div>
          <p className="text-xs text-secondary-var mt-1">
            Calculated from {includedAccounts.length} active wallet(s)
          </p>
        </div>

        <div className="flex items-center space-x-3 w-full md:w-auto">
          {accounts.length > 0 && (
            <button
              onClick={() => setIsTransferOpen(true)}
              className="flex-1 md:flex-none px-4 py-2.5 rounded-xl glass-btn-secondary text-primary-var text-xs font-bold flex items-center justify-center space-x-2 cursor-pointer"
            >
              <ArrowRightLeft className="w-4 h-4 text-[#EA3B35]" />
              <span>Transfer Funds</span>
            </button>
          )}

          <button
            onClick={() => setIsAddAccountOpen(true)}
            className="flex-1 md:flex-none px-4 py-2.5 rounded-xl glass-btn-primary text-white text-xs font-bold flex items-center justify-center space-x-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Wallet</span>
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-primary-var">Your Wallets & Cards ({accounts.length})</h3>
        <span className="text-xs text-secondary-var">Tap a card for details</span>
      </div>

      {accounts.length === 0 ? (
        <div className="py-16 text-center space-y-4 border-2 border-dashed border-theme rounded-2xl glass-card">
          <div className="w-14 h-14 rounded-2xl bg-[#EA3B35]/15 border border-[#EA3B35]/30 text-[#EA3B35] mx-auto flex items-center justify-center shadow-md shadow-[#EA3B35]/20">
            <Wallet className="w-7 h-7" />
          </div>
          <div>
            <div className="text-base font-bold text-primary-var">No Wallets Created Yet</div>
            <p className="text-xs text-secondary-var mt-1 max-w-sm mx-auto">
              Create wallets for your cash, bank accounts, bKash / Nagad / Rocket, DPS, savings or credit cards.
            </p>
          </div>
          <button
            onClick={() => setIsAddAccountOpen(true)}
            className="px-5 py-2.5 rounded-xl glass-btn-primary text-white text-xs font-bold cursor-pointer inline-flex items-center space-x-2"
          >
            <Plus className="w-4 h-4" />
            <span>Create First Wallet</span>
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {[...groups, ...(strays.length ? [{ type: 'other' as const, items: strays }] : [])].map((group, groupIndex, all) => {
            const info = getTypeInfo(group.type);
            const GroupIcon = getAccountIcon(group.type);
            const groupTotal = group.items.filter(a => !a.isExcluded).reduce((s, a) => s + a.currentBalance, 0);
            const isRealGroup = group.type !== 'other';

            return (
              <section key={group.type} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 min-w-0">
                    <GroupIcon className="w-4 h-4 text-[#EA3B35] shrink-0" />
                    <h4 className="text-sm font-bold text-primary-var truncate">
                      {group.type === 'other' ? 'Other' : info.groupLabel}
                    </h4>
                    <span className="text-xs text-secondary-var shrink-0">({group.items.length})</span>
                  </div>

                  <div className="flex items-center space-x-1 shrink-0">
                    <span className="text-xs font-bold text-primary-var mr-1">{formatAmount(groupTotal)}</span>
                    {isRealGroup && (
                      <>
                        <button
                          onClick={() => moveWalletGroup(group.type as any, 'up')}
                          disabled={groupIndex === 0}
                          className={iconButton}
                          title="Move section up"
                          aria-label="Move section up"
                        >
                          <ChevronUp className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => moveWalletGroup(group.type as any, 'down')}
                          disabled={groupIndex >= groups.length - 1 || groupIndex === all.length - 1}
                          className={iconButton}
                          title="Move section down"
                          aria-label="Move section down"
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {group.items.map((acc, index) => {
                    const Icon = getAccountIcon(acc.cardType);
                    const color = acc.colorHex || '#EA3B35';

                    return (
                      <div
                        key={acc.id}
                        onClick={() => setSelectedAccountForDetails(acc)}
                        className="p-4 sm:p-5 rounded-2xl glass-card glass-card-interactive border border-theme space-y-4 relative cursor-pointer"
                        style={{ borderTop: `4px solid ${color}` }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center space-x-3 min-w-0">
                            <div
                              className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center shadow-sm"
                              style={{ backgroundColor: `${color}25`, color }}
                            >
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-sm font-semibold text-primary-var truncate">{acc.name}</h4>
                              <p className="text-xs text-secondary-var truncate">{acc.bankName}</p>
                            </div>
                          </div>

                          <div className="flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => moveAccount(acc.id, 'up')}
                              disabled={index === 0}
                              className={iconButton}
                              title="Move up"
                              aria-label="Move wallet up"
                            >
                              <ChevronUp className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => moveAccount(acc.id, 'down')}
                              disabled={index === group.items.length - 1}
                              className={iconButton}
                              title="Move down"
                              aria-label="Move wallet down"
                            >
                              <ChevronDown className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setAccountToEdit(acc)}
                              className={iconButton}
                              title="Edit wallet"
                              aria-label="Edit wallet"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                requestDeleteConfirmation({
                                  title: 'Delete Wallet Card',
                                  message: `Are you sure you want to delete "${acc.name}"? This action cannot be undone.`,
                                  confirmText: 'Delete Wallet',
                                  onConfirm: () => deleteAccount(acc.id)
                                });
                              }}
                              className="p-1.5 rounded-lg text-secondary-var hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title="Delete Wallet"
                              aria-label="Delete wallet"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <span className="text-[11px] text-secondary-var uppercase tracking-wide">Current Balance</span>
                          <div className={`text-xl font-extrabold ${acc.currentBalance < 0 ? 'text-rose-500' : 'text-primary-var'}`}>
                            {formatAmount(acc.currentBalance)}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-theme flex items-center justify-between text-xs">
                          <span className="px-2 py-0.5 rounded glass-chip text-secondary-var">{info.label}</span>

                          {acc.isExcluded ? (
                            <span className="flex items-center space-x-1 text-amber-500 text-[11px] bg-amber-500/15 px-2 py-0.5 rounded-lg border border-amber-500/30">
                              <EyeOff className="w-3 h-3" />
                              <span>Excluded from Net</span>
                            </span>
                          ) : (
                            <span className="flex items-center space-x-1 text-emerald-500 text-[11px] bg-emerald-500/15 px-2 py-0.5 rounded-lg border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Included in Net</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
