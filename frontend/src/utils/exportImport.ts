import type { Account, Expense, PlannedTransaction, DebtDue, AppSettings, ExpenseTrackerBackup } from '../types';
import jsPDF from 'jspdf';

export function createJSONBackup(
  accounts: Account[],
  expenses: Expense[],
  plannedTransactions: PlannedTransaction[],
  debtsDues: DebtDue[],
  settings: AppSettings
): string {
  const backup: ExpenseTrackerBackup = {
    version: '2.0.0',
    exportDate: new Date().toISOString(),
    accounts,
    expenses,
    plannedTransactions,
    debtsDues,
    settings
  };

  return JSON.stringify(backup, null, 2);
}

// ---------------------------------------------------------------------------
// Backup import: the file is untrusted input, so every record is validated and cleaned.
// ---------------------------------------------------------------------------
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_RECORDS = 20000;

const text = (v: unknown, max: number, fallback = ''): string => (typeof v === 'string' ? v.slice(0, max) : fallback);
const finite = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function cleanAccount(raw: unknown): Account | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || !raw.id || typeof raw.name !== 'string') return null;
  return {
    id: raw.id.slice(0, 80),
    name: text(raw.name, 80),
    bankName: text(raw.bankName, 80, 'Personal'),
    cardType: text(raw.cardType, 20, 'bank') as Account['cardType'],
    startingBalance: finite(raw.startingBalance),
    currentBalance: finite(raw.currentBalance),
    colorHex: /^#[0-9a-fA-F]{6}$/.test(text(raw.colorHex, 7)) ? (raw.colorHex as string) : '#3B82F6',
    isExcluded: raw.isExcluded === true,
    theme: /^[a-z0-9-]{1,24}$/.test(text(raw.theme, 24)) ? (raw.theme as string) : undefined,
    cardLast4: /^\d{1,4}$/.test(text(raw.cardLast4, 4)) ? (raw.cardLast4 as string) : undefined
  };
}

function cleanExpense(raw: unknown): Expense | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  if (raw.type !== 'EXPENSE' && raw.type !== 'INCOME') return null;
  const amount = finite(raw.amount, NaN);
  if (!Number.isFinite(amount) || amount < 0 || typeof raw.walletId !== 'string' || typeof raw.date !== 'string') return null;
  return {
    id: raw.id.slice(0, 80),
    title: text(raw.title, 200),
    amount,
    type: raw.type,
    category: text(raw.category, 60, 'Other'),
    categoryIcon: text(raw.categoryIcon, 40, 'Tag'),
    walletId: raw.walletId.slice(0, 80),
    date: raw.date.slice(0, 40),
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string').slice(0, 20).map(t => t.slice(0, 40)) : [],
    note: text(raw.note, 500)
  };
}

const cleanList = <T,>(raw: unknown, cleaner: (r: unknown) => T | null): T[] =>
  Array.isArray(raw)
    ? raw.slice(0, MAX_RECORDS).map(cleaner).filter((x): x is T => x !== null)
    : [];

const cleanLoose = <T,>(raw: unknown): T[] =>
  Array.isArray(raw)
    ? (raw.slice(0, MAX_RECORDS).filter(r => isObject(r) && typeof r.id === 'string') as unknown as T[])
    : [];

export function parseJSONBackup(jsonString: string): ExpenseTrackerBackup | null {
  if (typeof jsonString !== 'string' || jsonString.length > MAX_BACKUP_BYTES) return null;
  try {
    const parsed: unknown = JSON.parse(jsonString);
    if (!isObject(parsed) || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.expenses)) return null;
    return {
      version: text(parsed.version, 20, '2.0.0'),
      exportDate: text(parsed.exportDate, 40),
      accounts: cleanList(parsed.accounts, cleanAccount),
      expenses: cleanList(parsed.expenses, cleanExpense),
      plannedTransactions: cleanLoose<PlannedTransaction>(parsed.plannedTransactions),
      debtsDues: cleanLoose<DebtDue>(parsed.debtsDues),
      settings: (isObject(parsed.settings) ? parsed.settings : {}) as unknown as AppSettings
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// CSV export (built by hand; no spreadsheet library needed)
// ---------------------------------------------------------------------------
/** Quotes a cell and neutralises spreadsheet formulas ("=1+1", "@SUM(...)") so Excel never runs them. */
function csvCell(value: string | number): string {
  let cell = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(cell)) cell = "'" + cell;
  return /[",\r\n]/.test(cell) ? '"' + cell.replace(/"/g, '""') + '"' : cell;
}

export function generateCSVContent(expenses: Expense[], accounts: Account[]): string {
  const accountMap = new Map(accounts.map(a => [a.id, a.name]));
  const header = ['ID', 'Date', 'Type', 'Title', 'Amount', 'Category', 'Wallet', 'Tags', 'Note'];

  const lines = expenses.map(exp =>
    [
      exp.id,
      new Date(exp.date).toLocaleDateString() + ' ' + new Date(exp.date).toLocaleTimeString(),
      exp.type,
      exp.title,
      exp.amount,
      exp.category,
      accountMap.get(exp.walletId) || 'Unknown Wallet',
      (exp.tags || []).join('; '),
      exp.note || ''
    ].map(csvCell).join(',')
  );

  // The BOM makes Excel open Bengali text correctly
  return '\uFEFF' + [header.join(','), ...lines].join('\r\n');
}

export function generatePDFReport(
  expenses: Expense[],
  accounts: Account[],
  settings: AppSettings,
  budgetPeriodName: string = 'Current Month'
): jsPDF {
  const doc = new jsPDF();
  const currency = settings.currency || '৳';

  // Title Header
  doc.setFillColor(12, 12, 14); // Dark charcoal accent
  doc.rect(0, 0, 210, 35, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.text('Expense Tracker Financial Report', 14, 20);
  
  doc.setFontSize(10);
  doc.setTextColor(160, 160, 160);
  doc.text(`Generated: ${new Date().toLocaleDateString()} | Period: ${budgetPeriodName}`, 14, 28);

  // Summary Totals
  const totalExpense = expenses
    .filter(e => e.type === 'EXPENSE')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalIncome = expenses
    .filter(e => e.type === 'INCOME')
    .reduce((sum, e) => sum + e.amount, 0);

  const netSavings = totalIncome - totalExpense;

  doc.setTextColor(30, 30, 30);
  doc.setFontSize(12);
  doc.text(`Total Income: ${currency}${totalIncome.toFixed(2)}`, 14, 45);
  doc.text(`Total Expenses: ${currency}${totalExpense.toFixed(2)}`, 80, 45);
  doc.text(`Net Savings: ${currency}${netSavings.toFixed(2)}`, 150, 45);

  doc.setLineWidth(0.5);
  doc.setDrawColor(200, 200, 200);
  doc.line(14, 50, 196, 50);

  // Transactions Table Header
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  doc.text('Date', 14, 58);
  doc.text('Title', 45, 58);
  doc.text('Category', 95, 58);
  doc.text('Type', 135, 58);
  doc.text('Amount', 170, 58);

  let y = 66;
  const accountMap = new Map(accounts.map(a => [a.id, a.name]));

  expenses.slice(0, 35).forEach(exp => {
    if (y > 275) {
      doc.addPage();
      y = 20;
    }

    doc.setFontSize(9);
    doc.setTextColor(40, 40, 40);
    doc.text(new Date(exp.date).toLocaleDateString(), 14, y);
    doc.text(exp.title.substring(0, 22), 45, y);
    doc.text(exp.category, 95, y);

    if (exp.type === 'INCOME') {
      doc.setTextColor(16, 185, 129); // Green
      doc.text('+ ' + currency + exp.amount.toFixed(2), 170, y);
      doc.text('Income', 135, y);
    } else {
      doc.setTextColor(239, 68, 68); // Red
      doc.text('- ' + currency + exp.amount.toFixed(2), 170, y);
      doc.text('Expense', 135, y);
    }

    y += 7;
  });

  return doc;
}
