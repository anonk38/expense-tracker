import React, { useState } from 'react';
import { Mail, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { api, ApiError } from '../../utils/api';
import type { AdminOverview } from '../../utils/api';

const PROVIDER_LABEL: Record<string, string> = {
  brevo: 'Brevo (API)',
  smtp: 'Gmail / SMTP',
  none: 'Not set up'
};

/** Shows how e-mail is configured and lets the admin send one test mail. Never shows keys or passwords. */
export const AdminEmailCard: React.FC<{ mail: AdminOverview['mail'] | undefined }> = ({ mail }) => {
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const r = await api.adminTestEmail(to.trim() || undefined);
      setResult({ ok: r.ok, text: r.detail });
    } catch (err) {
      setResult({ ok: false, text: err instanceof ApiError ? err.message : 'Could not send the test.' });
    } finally {
      setBusy(false);
    }
  };

  const provider = mail?.provider ?? 'none';

  return (
    <form onSubmit={send} className="glass-card rounded-2xl p-3 sm:p-4 space-y-3">
      <div className="flex items-start gap-2">
        <Mail className="w-4 h-4 mt-0.5 shrink-0 text-[#EA3B35]" />
        <div className="min-w-0">
          <div className="text-xs font-bold text-primary-var">E-mail delivery</div>
          <div className="text-[11px] text-secondary-var break-words">
            Provider: <b className="text-primary-var">{PROVIDER_LABEL[provider] ?? provider}</b>
            {mail?.sender ? <> · Sender: <b className="text-primary-var">{mail.sender}</b></> : null}
          </div>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="Send the test to (blank = your own e-mail)"
          autoComplete="email"
          className="flex-1 min-w-0 glass-input rounded-xl px-4 py-2.5 text-sm focus:outline-none"
        />
        <button type="submit" disabled={busy} className="btn btn-secondary btn-sm justify-center">
          <Send className="w-3.5 h-3.5" /> <span>{busy ? 'Sending…' : 'Send test e-mail'}</span>
        </button>
      </div>
      {result && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
            result.ok
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
              : 'bg-rose-500/15 border-rose-500/30 text-rose-500'
          }`}
        >
          {result.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
          <span className="break-words">{result.text}</span>
        </div>
      )}
    </form>
  );
};
