import React, { useState } from 'react';
import { AlertCircle, Download, Copy, CheckCircle2 } from 'lucide-react';

interface Props {
  codes: string[];
  username: string;
}

/** Shows one-time recovery codes with copy and download buttons. The codes are shown only once. */
export const RecoveryCodes: React.FC<Props> = ({ codes, username }) => {
  const [copied, setCopied] = useState(false);

  const fileText =
    `Expense Tracker recovery codes for "${username}"\n` +
    `Site: ${window.location.origin}\n\n` +
    codes.join('\n') +
    `\n\nEach code works ONCE to reset a forgotten password (Sign in > Forgot password).\n` +
    `Keep this file private and safe. Anyone with a code can reset your password.\n`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the codes are still on screen and can be downloaded */
    }
  };

  const download = () => {
    const blob = new Blob([fileText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'expense-tracker-recovery-codes.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-semibold flex items-start space-x-2">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Save these codes now. They are shown only once. Each code works one time and is the only way to reset a forgotten
          password. Keep them somewhere safe, not only on this phone.
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 select-text">
        {codes.map(code => (
          <div
            key={code}
            className="px-3 py-2 rounded-lg glass-input text-center font-mono text-sm font-bold tracking-wider text-primary-var"
          >
            {code}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={copy}
          className="py-2.5 rounded-xl glass-btn-secondary text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
        >
          {copied ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Copied' : 'Copy all'}</span>
        </button>
        <button
          type="button"
          onClick={download}
          className="py-2.5 rounded-xl glass-btn-secondary text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Download</span>
        </button>
      </div>
    </div>
  );
};
