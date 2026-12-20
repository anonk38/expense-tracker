import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Expense } from '../../types';

interface Props {
  expense: Expense;
  /** Called right before the edit form opens (e.g. to close a window that is open behind it). */
  onBeforeEdit?: () => void;
}

/** Edit + delete buttons for one transaction. Always visible, so they also work on a phone. */
export const TransactionActions: React.FC<Props> = ({ expense, onBeforeEdit }) => {
  const { setExpenseToEdit, deleteExpense, requestDeleteConfirmation, settings } = useApp();
  const currency = settings.currency || '৳';
  const isTransfer = expense.category === 'Transfer';

  return (
    <div className="flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        onClick={() => {
          onBeforeEdit?.();
          setExpenseToEdit(expense);
        }}
        className="p-2 rounded-lg text-secondary-var hover:text-primary-var hover:bg-white/10 transition-colors cursor-pointer"
        title="Edit transaction"
        aria-label="Edit transaction"
      >
        <Pencil className="w-4 h-4" />
      </button>
      <button
        onClick={() =>
          requestDeleteConfirmation({
            title: 'Delete Transaction',
            message: `Delete "${expense.title}" (${currency}${expense.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })})? Your wallet balance will be adjusted.${isTransfer ? ' Both sides of this transfer will be removed.' : ''}`,
            confirmText: 'Delete',
            onConfirm: () => deleteExpense(expense.id)
          })
        }
        className="p-2 rounded-lg text-secondary-var hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
        title="Delete transaction"
        aria-label="Delete transaction"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
};
