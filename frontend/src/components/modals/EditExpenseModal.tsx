import React, { useState } from 'react';
import { X, Save, Calculator, Trash2, ArrowRightLeft } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { evaluateMathExpression } from '../../utils/mathEvaluator';
import { MobileFeeFields, useMobileFee } from '../common/MobileFeeFields';
import type { Expense } from '../../types';

const EXPENSE_CATEGORIES = ['Food', 'Shopping', 'Travel', 'Bills', 'Health', 'Utilities'];
const INCOME_CATEGORIES = ['Salary', 'Investment', 'Freelance', 'Gifts'];

const toLocalInput = (iso: string): string => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return new Date().toISOString().slice(0, 16);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const EditForm: React.FC<{ expense: Expense }> = ({ expense }) => {
  const { accounts, customCategories, updateExpense, addExpense, setExpenseToEdit, deleteExpense, requestDeleteConfirmation } = useApp();

  const [title, setTitle] = useState(expense.title);
  const [amountInput, setAmountInput] = useState(String(expense.amount));
  const [type, setType] = useState<'EXPENSE' | 'INCOME'>(expense.type);
  const [category, setCategory] = useState(expense.category);
  const [walletId, setWalletId] = useState(expense.walletId);
  const [date, setDate] = useState(toLocalInput(expense.date));
  const [tagsInput, setTagsInput] = useState((expense.tags || []).join(', '));
  const [note, setNote] = useState(expense.note || '');

  const mathResult = evaluateMathExpression(amountInput);
  const canSave = title.trim().length > 0 && mathResult.isValid && mathResult.value > 0;
  const mf = useMobileFee(accounts.find(a => a.id === walletId), mathResult.isValid ? mathResult.value : 0);

  const options = Array.from(
    new Set([
      ...(type === 'EXPENSE' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES),
      ...customCategories.filter(c => c.type === type).map(c => c.name),
      ...(expense.type === type ? [expense.category] : [])
    ])
  );

  const close = () => setExpenseToEdit(null);

  const handleDelete = () => {
    setExpenseToEdit(null);
    requestDeleteConfirmation({
      title: 'Delete Transaction',
      message: `Delete "${expense.title}"? Your wallet balance will be adjusted.`,
      confirmText: 'Delete',
      onConfirm: () => deleteExpense(expense.id)
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const categoryChanged = category !== expense.category || type !== expense.type;
    updateExpense(expense.id, {
      title: title.trim(),
      amount: mathResult.value,
      type,
      category,
      categoryIcon: categoryChanged ? (type === 'INCOME' ? 'Briefcase' : 'Utensils') : expense.categoryIcon,
      walletId,
      date: new Date(date).toISOString(),
      tags: tagsInput.split(',').map(t => t.trim()).filter(t => t.length > 0),
      note: note.trim()
    });
    // Optional: add the Send Money / Cash Out / NPSB charge for a transaction that was logged earlier
    if (type === 'EXPENSE' && mf.txType !== 'none' && mf.fee > 0) {
      addExpense({
        title: mf.title,
        amount: mf.fee,
        type: 'EXPENSE',
        category: 'Fees & Charges',
        categoryIcon: 'Banknote',
        walletId,
        date: new Date(date).toISOString(),
        tags: ['mobile-banking', 'fee'],
        note: `Charge for: ${title.trim()}`
      });
    }
    close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4 select-none">
      <form onSubmit={handleSubmit} className="w-full max-w-lg rounded-2xl glass-modal border border-theme p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between pb-1 border-b border-theme">
          <h3 className="text-base font-bold text-primary-var">Edit Transaction</h3>
          <button type="button" onClick={close} className="p-1.5 rounded-xl glass-btn-secondary cursor-pointer" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 p-1 rounded-xl glass-card border border-theme">
          {(['EXPENSE', 'INCOME'] as const).map(t => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setType(t);
                setCategory((t === 'EXPENSE' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES)[0]);
              }}
              className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${type === t ? 'glass-btn-primary' : 'text-secondary-var'}`}
            >
              {t === 'EXPENSE' ? 'Expense' : 'Income'}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-secondary-var">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full glass-input rounded-xl px-4 py-2.5 text-sm focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-secondary-var">Amount (you can type math like 120*3+50)</label>
          <div className="relative">
            <Calculator className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary-var" />
            <input
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full glass-input rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none"
            />
          </div>
          {amountInput && (
            <div className={`text-[11px] font-semibold ${mathResult.isValid && mathResult.value > 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
              {mathResult.isValid && mathResult.value > 0 ? `= ${mathResult.value}` : 'Enter a valid amount greater than 0'}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary-var">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full glass-input rounded-xl px-3 py-2.5 text-sm focus:outline-none"
            >
              {options.map(o => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary-var">Wallet</label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full glass-input rounded-xl px-3 py-2.5 text-sm focus:outline-none"
            >
              {accounts.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-secondary-var">Date & time</label>
          <input
            type="datetime-local"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full glass-input rounded-xl px-3 py-2.5 text-sm focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary-var">Tags (comma separated)</label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="w-full glass-input rounded-xl px-3 py-2.5 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary-var">Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full glass-input rounded-xl px-3 py-2.5 text-sm focus:outline-none"
            />
          </div>
        </div>

        {type === 'EXPENSE' && <MobileFeeFields mf={mf} amount={mathResult.isValid ? mathResult.value : 0} editMode />}

        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={handleDelete}
            aria-label="Delete transaction"
            className="py-3 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 border border-rose-500/30 text-xs font-bold cursor-pointer flex items-center justify-center"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={close} className="flex-1 py-3 rounded-xl glass-btn-secondary text-xs font-bold cursor-pointer">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="flex-1 py-3 rounded-xl glass-btn-primary text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>Save changes</span>
          </button>
        </div>
      </form>
    </div>
  );
};

const TransferEditForm: React.FC<{ expense: Expense }> = ({ expense }) => {
  const { accounts, getTransferLegs, updateTransfer, setExpenseToEdit, deleteExpense, requestDeleteConfirmation } = useApp();
  const legs = getTransferLegs(expense);

  const [fromWalletId, setFromWalletId] = useState(legs ? legs.out.walletId : '');
  const [toWalletId, setToWalletId] = useState(legs ? legs.in.walletId : '');
  const [amountInput, setAmountInput] = useState(String(expense.amount));
  const [date, setDate] = useState(toLocalInput(expense.date));
  const [note, setNote] = useState(expense.note || '');

  const mathResult = evaluateMathExpression(amountInput);
  const canSave = !!legs && fromWalletId !== '' && toWalletId !== '' && fromWalletId !== toWalletId && mathResult.isValid && mathResult.value > 0;
  const close = () => setExpenseToEdit(null);

  const handleDelete = () => {
    setExpenseToEdit(null);
    requestDeleteConfirmation({
      title: 'Delete Transfer',
      message: 'Delete this transfer? Both sides will be removed and both wallet balances restored.',
      confirmText: 'Delete',
      onConfirm: () => deleteExpense(expense.id)
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    updateTransfer(expense.id, {
      fromWalletId,
      toWalletId,
      amount: mathResult.value,
      date: new Date(date).toISOString(),
      note: note.trim()
    });
    close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4 select-none">
      <form onSubmit={handleSubmit} className="w-full max-w-lg rounded-2xl glass-modal border border-theme p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between pb-1 border-b border-theme">
          <h3 className="text-base font-bold text-primary-var flex items-center space-x-2">
            <ArrowRightLeft className="w-5 h-5 text-[#EA3B35]" />
            <span>Edit Transfer</span>
          </h3>
          <button type="button" onClick={close} className="p-1.5 rounded-xl glass-btn-secondary cursor-pointer" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary-var">From wallet</label>
            <select
              value={fromWalletId}
              onChange={(e) => setFromWalletId(e.target.value)}
              className="w-full glass-input rounded-xl px-3 py-2.5 text-sm focus:outline-none"
            >
              {accounts.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary-var">To wallet</label>
            <select
              value={toWalletId}
              onChange={(e) => setToWalletId(e.target.value)}
              className="w-full glass-input rounded-xl px-3 py-2.5 text-sm focus:outline-none"
            >
              {accounts.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
        </div>
        {fromWalletId === toWalletId && (
          <div className="text-[11px] font-semibold text-rose-500">Choose two different wallets</div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-secondary-var">Amount (maths allowed)</label>
          <div className="relative">
            <Calculator className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary-var" />
            <input
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full glass-input rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none"
            />
          </div>
          {amountInput && (
            <div className={`text-[11px] font-semibold ${mathResult.isValid && mathResult.value > 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
              {mathResult.isValid && mathResult.value > 0 ? `= ${mathResult.value}` : 'Enter a valid amount greater than 0'}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary-var">Date & time</label>
            <input
              type="datetime-local"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full glass-input rounded-xl px-3 py-2.5 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary-var">Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full glass-input rounded-xl px-3 py-2.5 text-sm focus:outline-none"
            />
          </div>
        </div>

        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={handleDelete}
            aria-label="Delete transfer"
            className="py-3 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 border border-rose-500/30 text-xs font-bold cursor-pointer flex items-center justify-center"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={close} className="flex-1 py-3 rounded-xl glass-btn-secondary text-xs font-bold cursor-pointer">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="flex-1 py-3 rounded-xl glass-btn-primary text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>Save changes</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const EditExpenseModal: React.FC = () => {
  const { expenseToEdit, getTransferLegs } = useApp();
  if (!expenseToEdit) return null;
  if (getTransferLegs(expenseToEdit)) return <TransferEditForm key={expenseToEdit.id} expense={expenseToEdit} />;
  return <EditForm key={expenseToEdit.id} expense={expenseToEdit} />;
};
