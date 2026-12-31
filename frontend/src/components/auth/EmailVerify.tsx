import React, { useState } from 'react';
import { MailCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api, ApiError } from '../../utils/api';
import { SpamHint } from './SpamHint';

interface Props {
  email: string;
  onVerified: (email: string) => void;
  onCancel?: () => void;
}

/** Asks for the 6-digit code that was e-mailed to `email` and confirms it with the server. */
export const EmailVerify: React.FC<Props> = ({ email, onVerified, onCancel }) => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (code.replace(/\D/g, '').length !== 6) {
      setError('Enter the 6-digit code from the e-mail');
      return;
    }
    setBusy(true);
    try {
      const res = await api.emailVerify(code);
      setDone(true);
      onVerified(res.email);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not confirm the code');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center space-x-2">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>E-mail confirmed: {email}</span>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-2.5">
      <div className="flex items-start space-x-2 text-xs text-secondary-var leading-relaxed">
        <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#EA3B35]" />
        <span>
          We sent a 6-digit code to <b className="text-primary-var break-all">{email}</b>. It works for 15 minutes.
        </span>
      </div>
      <SpamHint />
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      <div className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="123456"
          className="flex-1 min-w-0 glass-input rounded-xl px-4 py-2.5 text-center text-lg font-mono tracking-[0.35em] focus:outline-none"
        />
        <button type="submit" disabled={busy} className="btn btn-primary px-5">
          {busy ? '...' : 'Confirm'}
        </button>
      </div>
      {onCancel && (
        <button type="button" onClick={onCancel} className="text-xs font-semibold text-secondary-var underline underline-offset-2 cursor-pointer">
          Not now
        </button>
      )}
    </form>
  );
};
