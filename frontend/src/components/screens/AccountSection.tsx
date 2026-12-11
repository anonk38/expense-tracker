import React, { useState } from 'react';
import { Cloud, KeyRound, LogOut, CheckCircle2, AlertCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api, ApiError } from '../../utils/api';

export const AccountSection: React.FC = () => {
  const { username, syncStatus, syncNow, logout } = useApp();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const statusText: Record<string, string> = {
    loading: 'Loading...',
    saving: 'Saving...',
    synced: 'All changes saved to the server',
    offline: 'Offline - will sync when connected',
    error: 'Sync conflict - choose a version'
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (next.length < 8) {
      setMsg({ ok: false, text: 'New password must be at least 8 characters' });
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(current, next);
      setCurrent('');
      setNext('');
      setMsg({ ok: true, text: 'Password changed' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? err.message : 'Could not change password' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 rounded-2xl glass-card border border-theme space-y-4">
      <div className="flex items-center space-x-2">
        <Cloud className="w-5 h-5 text-[#EA3B35]" />
        <h3 className="text-base font-bold text-primary-var">Account & Sync</h3>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-primary-var">Signed in as {username}</div>
          <div className="text-xs text-secondary-var">{statusText[syncStatus]}</div>
        </div>
        <div className="flex gap-2">
          <button onClick={syncNow} className="py-2.5 px-4 rounded-xl glass-btn-secondary text-xs font-bold cursor-pointer">
            Sync now
          </button>
          <button
            onClick={() => void logout()}
            className="py-2.5 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 border border-rose-500/30 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Log out</span>
          </button>
        </div>
      </div>

      <form onSubmit={changePassword} className="space-y-3 pt-2 border-t border-theme">
        <div className="flex items-center space-x-2 text-xs font-semibold text-secondary-var">
          <KeyRound className="w-4 h-4" />
          <span>Change password</span>
        </div>
        {msg && (
          <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center space-x-2 ${
            msg.ok ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500' : 'bg-rose-500/15 border-rose-500/30 text-rose-500'
          }`}>
            {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{msg.text}</span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder="Current password"
            autoComplete="current-password"
            className="glass-input rounded-xl px-4 py-2.5 text-xs focus:outline-none"
          />
          <input
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            placeholder="New password (min 8 characters)"
            autoComplete="new-password"
            className="glass-input rounded-xl px-4 py-2.5 text-xs focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !current || !next}
          className="py-2.5 px-4 rounded-xl glass-btn-secondary text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          Update password
        </button>
      </form>
    </div>
  );
};
