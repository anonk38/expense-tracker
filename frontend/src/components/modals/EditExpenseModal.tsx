import React, { useState } from 'react';
import { X, Save, Calculator } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { evaluateMathExpression } from '../../utils/mathEvaluator';
import type { Expense } from '../../types';

const EXPENSE_CATEGORIES = ['Food', 'Shopping', 'Travel', 'Bills', 'Health', 'Utilities'];
const INCOME_CATEGORIES = ['Salary', 'Investment', 'Freelance', 'Gifts'];

const toLocalInput = (iso: string): string => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return new Date().toISOString().slice(0, 16);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const EditForm: React.FC<{ expense: Expense }> = ({ expense }) => {
  const { accounts, customCategories, updateExpense, setExpenseToEdit } = useApp();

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

  const options = Array.from(
    new Set([
      ...(type === 'EXPENSE' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES),
      ...customCategories.filter(c => c.type === type).map(c => c.name),
      ...(expense.type === type ? [expense.category] : [])
    ])
  );

  const close = () => setExpenseToEdit(null);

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

        <div className="flex gap-3 pt-1">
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
  const { expenseToEdit } = useApp();
  if (!expenseToEdit) return null;
  return <EditForm key={expenseToEdit.id} expense={expenseToEdit} />;
};
