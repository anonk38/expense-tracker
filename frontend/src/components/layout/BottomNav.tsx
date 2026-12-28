import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useIsAdmin, requestScrollTop } from '../../context/AdminContext';
import {
  LayoutDashboard, Wallet, CalendarClock, Scale, History, Settings,
  Plus, ArrowRightLeft, BarChart3, Menu, X, Database, ShieldCheck
} from 'lucide-react';

export const BottomNav: React.FC = () => {
  const { activeTab, setActiveTab, setIsAddExpenseOpen, setIsTransferOpen, setIsExportImportOpen } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);

  const isAdmin = useIsAdmin();

  const go = (tab: string) => {
    if (tab === activeTab) requestScrollTop();
    else setActiveTab(tab);
    setMoreOpen(false);
  };

  const moreItems = [
    { id: 'planned', label: 'Planned', icon: CalendarClock },
    { id: 'debts', label: 'Debts', icon: Scale },
    { id: 'history', label: 'History', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(isAdmin ? [{ id: 'admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];
  const moreActive = moreItems.some(i => i.id === activeTab);

  const tabClass = (active: boolean) =>
    `flex-1 flex flex-col items-center justify-center space-y-0.5 py-2 text-[10px] font-semibold cursor-pointer transition-colors ${
      active ? 'text-[#EA3B35]' : 'text-secondary-var'
    }`;

  return (
    <>
      {moreOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" onClick={() => setMoreOpen(false)}>
          <div
            className="absolute left-3 right-3 bottom-[calc(4.5rem_+_env(safe-area-inset-bottom))] glass-modal rounded-2xl border border-theme p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-primary-var">More</span>
              <button onClick={() => setMoreOpen(false)} className="p-1.5 rounded-lg glass-btn-secondary cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {moreItems.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => go(item.id)}
                    className={`py-3 rounded-xl flex items-center justify-center space-x-2 text-xs font-semibold cursor-pointer ${
                      activeTab === item.id ? 'glass-btn-primary' : 'glass-btn-secondary'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                onClick={() => { setMoreOpen(false); setIsTransferOpen(true); }}
                className="py-3 rounded-xl glass-btn-secondary flex items-center justify-center space-x-2 text-xs font-semibold cursor-pointer"
              >
                <ArrowRightLeft className="w-4 h-4 text-[#EA3B35]" />
                <span>Transfer</span>
              </button>
              <button
                onClick={() => { setMoreOpen(false); setIsExportImportOpen(true); }}
                className="py-3 rounded-xl glass-btn-secondary flex items-center justify-center space-x-2 text-xs font-semibold cursor-pointer"
              >
                <Database className="w-4 h-4 text-[#EA3B35]" />
                <span>Backup</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="md:hidden shrink-0 glass-panel border-t border-theme flex items-stretch safe-bottom relative z-50 select-none">
        <button onClick={() => go('home')} className={tabClass(activeTab === 'home')}>
          <LayoutDashboard className="w-5 h-5" />
          <span>Home</span>
        </button>
        <button onClick={() => go('accounts')} className={tabClass(activeTab === 'accounts')}>
          <Wallet className="w-5 h-5" />
          <span>Wallets</span>
        </button>
        <div className="flex-1 flex items-center justify-center">
          <button
            onClick={() => setIsAddExpenseOpen(true)}
            aria-label="Log transaction"
            className="-mt-6 w-14 h-14 rounded-full glass-btn-primary flex items-center justify-center cursor-pointer"
          >
            <Plus className="w-7 h-7 stroke-[2.5]" />
          </button>
        </div>
        <button onClick={() => go('analytics')} className={tabClass(activeTab === 'analytics')}>
          <BarChart3 className="w-5 h-5" />
          <span>Insights</span>
        </button>
        <button onClick={() => setMoreOpen(v => !v)} className={tabClass(moreActive || moreOpen)}>
          <Menu className="w-5 h-5" />
          <span>More</span>
        </button>
      </nav>
    </>
  );
};
