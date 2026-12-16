import React, { useState } from 'react';
import { User, KeyRound, Eye, EyeOff, AlertCircle, Smartphone } from 'lucide-react';
import { api, ApiError } from '../../utils/api';
import { APP_VERSION_LABEL } from '../../version';

interface LoginScreenProps {
  canRegister: boolean;
  hasUsers: boolean;
  initialError?: string;
  onAuthenticated: (username: string) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ canRegister, hasUsers, initialError, onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>(!hasUsers && canRegister ? 'register' : 'login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string>(initialError || '');
  const [busy, setBusy] = useState(false);

  const isRegister = mode === 'register';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const name = username.trim();
    if (isRegister) {
      if (!/^[A-Za-z0-9_.-]{3,32}$/.test(name)) {
        setError('Username: 3-32 characters (letters, numbers, . _ -)');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters');
        return;
      }
      if (password !== confirm) {
        setError('Passwords do not match');
        return;
      }
    } else if (!name || !password) {
      setError('Enter your username and password');
      return;
    }

    setBusy(true);
    try {
      const res = isRegister ? await api.register(name, password) : await api.login(name, password);
      onAuthenticated(res.username);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-app-main text-primary-var safe-top safe-bottom relative">
      <div className="fixed inset-0 pointer-events-none overflow-hidden opacity-60 dark:opacity-30">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-gradient-to-br from-[#EA3B35]/25 via-rose-400/15 to-transparent blur-3xl" />
        <div className="absolute bottom-0 -right-32 w-[28rem] h-[28rem] rounded-full bg-gradient-to-br from-indigo-500/20 via-purple-400/15 to-blue-500/15 blur-3xl" />
      </div>

      <div className="min-h-full flex items-center justify-center p-4 relative z-10">
        <div className="w-full max-w-sm space-y-5">
          <div className="text-center space-y-2">
            <img src="/logo.png" alt="Expense Tracker" className="w-16 h-16 mx-auto rounded-2xl object-contain shadow-lg" />
            <h1 className="text-2xl font-bold tracking-tight">Expense Tracker</h1>
            <p className="text-[11px] text-secondary-var">{APP_VERSION_LABEL}</p>
            <p className="text-xs text-secondary-var">
              {isRegister ? (hasUsers ? 'Create a new account' : 'Create your account to get started') : 'Sign in to open your ledger'}
            </p>
          </div>

          <form onSubmit={submit} className="p-6 rounded-2xl glass-modal border border-theme space-y-4 shadow-2xl">
            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-secondary-var">Username</label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary-var" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full glass-input rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-secondary-var">Password</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary-var" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  className="w-full glass-input rounded-xl pl-10 pr-11 py-3 text-sm focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-secondary-var cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isRegister && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-secondary-var">Confirm password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  className="w-full glass-input rounded-xl px-4 py-3 text-sm focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl glass-btn-primary font-bold text-sm cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Please wait...' : isRegister ? 'Create account' : 'Sign in'}
            </button>

            {canRegister && hasUsers && (
              <button
                type="button"
                onClick={() => {
                  setMode(isRegister ? 'login' : 'register');
                  setError('');
                }}
                className="w-full text-xs font-semibold text-[#EA3B35] cursor-pointer"
              >
                {isRegister ? 'I already have an account' : 'Create a new account'}
              </button>
            )}
          </form>

          <div className="p-3 rounded-2xl glass-card text-[11px] text-secondary-var flex items-start space-x-2">
            <Smartphone className="w-4 h-4 shrink-0 text-[#EA3B35] mt-0.5" />
            <span>
              <b className="text-primary-var">iPhone:</b> open this page in Safari, tap Share, then{' '}
              <b className="text-primary-var">Add to Home Screen</b> to install it like an app.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
