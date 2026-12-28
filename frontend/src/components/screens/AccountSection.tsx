import React, { useEffect, useState } from 'react';
import { Cloud, KeyRound, LogOut, CheckCircle2, AlertCircle, LifeBuoy, Mail } from 'lucide-react';
import { RecoveryCodes } from '../auth/RecoveryCodes';
import { EmailVerify } from '../auth/EmailVerify';
import { useApp } from '../../context/AppContext';
import { api, ApiError } from '../../utils/api';

export const AccountSection: React.FC = () => {
  const { username, syncStatus, syncNow, logout } = useApp();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // recovery codes (for "Forgot password")
  const [remaining, setRemaining] = useState<number | null>(null);
  const [recPassword, setRecPassword] = useState('');
  const [recBusy, setRecBusy] = useState(false);
  const [recError, setRecError] = useState('');
  const [freshCodes, setFreshCodes] = useState<string[] | null>(null);

  // recovery e-mail (for "Forgot password" by e-mail, and to sign in with the e-mail)
  const [mailConfigured, setMailConfigured] = useState(false);
  const [savedEmail, setSavedEmail] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [mailPassword, setMailPassword] = useState('');
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [mailBusy, setMailBusy] = useState(false);
  const [mailMsg, setMailMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api.emailStatus()
      .then(r => {
        setMailConfigured(r.configured);
        setSavedEmail(r.email);
      })
      .catch(() => setMailConfigured(false));
  }, []);

  const sendEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setMailMsg(null);
    setMailBusy(true);
    try {
      await api.emailRequest(newEmail.trim(), mailPassword);
      setPendingEmail(newEmail.trim());
      setMailPassword('');
    } catch (err) {
      setMailMsg({ ok: false, text: err instanceof ApiError ? err.message : 'Could not send the code' });
    } finally {
      setMailBusy(false);
    }
  };

  const removeEmail = async () => {
    setMailMsg(null);
    if (!mailPassword) {
      setMailMsg({ ok: false, text: 'Type your current password first, then press Remove' });
      return;
    }
    setMailBusy(true);
    try {
      await api.emailRemove(mailPassword);
      setSavedEmail(null);
      setMailPassword('');
      setMailMsg({ ok: true, text: 'E-mail removed' });
    } catch (err) {
      setMailMsg({ ok: false, text: err instanceof ApiError ? err.message : 'Could not remove the e-mail' });
    } finally {
      setMailBusy(false);
    }
  };

  useEffect(() => {
    api.recoveryStatus().then(r => setRemaining(r.remaining)).catch(() => setRemaining(null));
  }, []);

  const makeCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecError('');
    setRecBusy(true);
    try {
      const res = await api.generateRecovery(recPassword);
      setFreshCodes(res.recoveryCodes);
      setRemaining(res.recoveryCodes.length);
      setRecPassword('');
    } catch (err) {
      setRecError(err instanceof ApiError ? err.message : 'Could not create codes');
    } finally {
      setRecBusy(false);
    }
  };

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

      {mailConfigured && (
        <div className="space-y-3 pt-2 border-t border-theme">
          <div className="flex items-center space-x-2 text-xs font-semibold text-secondary-var">
            <Mail className="w-4 h-4" />
            <span>Recovery e-mail</span>
          </div>
          <p className="text-xs text-secondary-var">
            {savedEmail
              ? <>Confirmed: <b className="text-primary-var break-all">{savedEmail}</b>. Use <i>Forgot password</i> on the sign-in page to get a code by e-mail. You can also sign in with this e-mail.</>
              : 'Add an e-mail so you can reset a forgotten password with a code, and sign in with the e-mail.'}
          </p>
          {mailMsg && (
            <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center space-x-2 ${
              mailMsg.ok ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500' : 'bg-rose-500/15 border-rose-500/30 text-rose-500'
            }`}>
              {mailMsg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{mailMsg.text}</span>
            </div>
          )}
          {pendingEmail ? (
            <EmailVerify
              email={pendingEmail}
              onVerified={(mail) => {
                setSavedEmail(mail);
                setPendingEmail(null);
                setNewEmail('');
                setMailMsg({ ok: true, text: 'E-mail confirmed' });
              }}
              onCancel={() => setPendingEmail(null)}
            />
          ) : (
            <form onSubmit={sendEmailCode} className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder={savedEmail ? 'New e-mail address' : 'Your e-mail address'}
                  autoComplete="email"
                  autoCapitalize="none"
                  className="glass-input rounded-xl px-4 py-2.5 text-xs focus:outline-none"
                />
                <input
                  type="password"
                  value={mailPassword}
                  onChange={(e) => setMailPassword(e.target.value)}
                  placeholder="Your current password"
                  autoComplete="current-password"
                  className="glass-input rounded-xl px-4 py-2.5 text-xs focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={mailBusy || !newEmail || !mailPassword} className="btn btn-secondary btn-sm">
                  {savedEmail ? 'Change e-mail' : 'Send confirmation code'}
                </button>
                {savedEmail && (
                  <button type="button" onClick={() => void removeEmail()} disabled={mailBusy} className="btn btn-danger btn-sm">
                    Remove e-mail
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      )}

      <div className="space-y-3 pt-2 border-t border-theme">
        <div className="flex items-center space-x-2 text-xs font-semibold text-secondary-var">
          <LifeBuoy className="w-4 h-4" />
          <span>Recovery codes (for "Forgot password")</span>
        </div>
        <p className="text-xs text-secondary-var">
          {remaining === null
            ? 'Recovery codes let you set a new password if you forget it. Your data is never lost.'
            : remaining === 0
              ? 'You have no unused recovery codes. Create new ones now.'
              : `${remaining} unused recovery code(s) left. Each works once.`}
        </p>
        {freshCodes ? (
          <div className="space-y-2">
            <RecoveryCodes codes={freshCodes} username={username} />
            <button
              type="button"
              onClick={() => setFreshCodes(null)}
              className="py-2.5 px-4 rounded-xl glass-btn-secondary text-xs font-bold cursor-pointer"
            >
              I saved them, close
            </button>
          </div>
        ) : (
          <form onSubmit={makeCodes} className="space-y-2">
            {recError && (
              <div className="p-3 rounded-xl border bg-rose-500/15 border-rose-500/30 text-rose-500 text-xs font-semibold flex items-center space-x-2">
                <AlertCircle className="w-4 h-4" />
                <span>{recError}</span>
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="password"
                value={recPassword}
                onChange={(e) => setRecPassword(e.target.value)}
                placeholder="Your current password"
                autoComplete="current-password"
                className="flex-1 glass-input rounded-xl px-4 py-2.5 text-xs focus:outline-none"
              />
              <button
                type="submit"
                disabled={recBusy || !recPassword}
                className="py-2.5 px-4 rounded-xl glass-btn-secondary text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {remaining ? 'Create new codes' : 'Create codes'}
              </button>
            </div>
            <p className="text-[11px] text-secondary-var">Creating new codes makes all older codes stop working.</p>
          </form>
        )}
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
