import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { createJSONBackup, parseJSONBackup, generateCSVContent, generatePDFReport, MAX_BACKUP_BYTES } from '../../utils/exportImport';
import { X, Database, Download, Upload, FileText, CheckCircle2, AlertCircle } from 'lucide-react';

export const ExportImportModal: React.FC = () => {
  const {
    isExportImportOpen,
    setIsExportImportOpen,
    accounts,
    expenses,
    plannedTransactions,
    debtsDues,
    settings,
    importBackupData
  } = useApp();

  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!isExportImportOpen) return null;

  const download = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // 1. Export JSON Backup
  const handleExportJSON = () => {
    const jsonStr = createJSONBackup(accounts, expenses, plannedTransactions, debtsDues, settings);
    download(jsonStr, 'expense_tracker_backup.json', 'application/json');
    setStatusMessage({ type: 'success', text: 'Backup downloaded as expense_tracker_backup.json' });
  };

  // 2. Import JSON Backup (the file is validated before anything is imported)
  const handleImportJSON = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return;
      if (file.size > MAX_BACKUP_BYTES) {
        setStatusMessage({ type: 'error', text: 'File is too large (maximum 5 MB)' });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const backup = parseJSONBackup(String(reader.result || ''));
        if (backup) {
          importBackupData(backup);
          setStatusMessage({ type: 'success', text: 'Backup data imported successfully!' });
        } else {
          setStatusMessage({ type: 'error', text: 'Invalid backup file format' });
        }
      };
      reader.onerror = () => setStatusMessage({ type: 'error', text: 'Could not read the file' });
      reader.readAsText(file);
    };
    input.click();
  };

  // 3. Export CSV
  const handleExportCSV = () => {
    download(generateCSVContent(expenses, accounts), 'expenses_ledger.csv', 'text/csv;charset=utf-8');
    setStatusMessage({ type: 'success', text: 'CSV ledger downloaded' });
  };

  // 4. Export PDF Financial Report
  const handleExportPDF = async () => {
    const doc = generatePDFReport(expenses, accounts, settings, settings.budget.periodType);
    doc.save('Expense_Tracker_Financial_Report.pdf');
    setStatusMessage({ type: 'success', text: 'PDF Financial Report downloaded!' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4 select-none animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-2xl glass-modal border border-theme p-6 space-y-5 shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-1 border-b border-theme">
          <h3 className="text-base font-bold text-primary-var flex items-center space-x-2">
            <Database className="w-5 h-5 text-[#EA3B35]" />
            <span>Data Sync & Backup Manager</span>
          </h3>
          <button
            onClick={() => setIsExportImportOpen(false)}
            className="p-1.5 rounded-xl text-secondary-var hover:text-primary-var glass-btn-secondary transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {statusMessage && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center space-x-2 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                : 'bg-rose-500/15 border-rose-500/30 text-rose-500'
            }`}
          >
            {statusMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <div className="space-y-3">
          {/* Card 1: Android <-> Desktop Sync (JSON) */}
          <div className="p-4 rounded-xl glass-card border border-theme space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-primary-var">Full JSON Backup Sync</h4>
                <p className="text-xs text-secondary-var">Import an Android backup or save a copy of your data</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                onClick={handleExportJSON}
                className="py-2.5 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 border border-emerald-500/30 text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export JSON</span>
              </button>

              <button
                onClick={handleImportJSON}
                className="py-2.5 px-3 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-500 border border-indigo-500/30 text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Import JSON</span>
              </button>
            </div>
          </div>

          {/* Card 2: Export CSV Ledger */}
          <div className="p-4 rounded-xl glass-card border border-theme flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold text-primary-var">CSV Ledger Export</h4>
              <p className="text-xs text-secondary-var">Open transaction logs in Excel or Google Sheets</p>
            </div>
            <button
              onClick={handleExportCSV}
              className="px-4 py-2 rounded-xl glass-btn-secondary text-primary-var text-xs font-semibold flex items-center space-x-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-purple-500" />
              <span>Export CSV</span>
            </button>
          </div>

          {/* Card 3: Generate PDF Report */}
          <div className="p-4 rounded-xl glass-card border border-theme flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold text-primary-var">PDF Financial Summary Report</h4>
              <p className="text-xs text-secondary-var">Download a formatted PDF statement with totals</p>
            </div>
            <button
              onClick={handleExportPDF}
              className="px-4 py-2 rounded-xl glass-btn-secondary text-primary-var text-xs font-semibold flex items-center space-x-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-amber-500" />
              <span>Download PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
