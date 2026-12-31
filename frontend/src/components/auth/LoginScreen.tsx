import React, { useState } from 'react';
import { User, KeyRound, Eye, EyeOff, AlertCircle, CheckCircle2, Smartphone, LifeBuoy, Mail } from 'lucide-react';
import { api, ApiError } from '../../utils/api';
import { APP_VERSION_LABEL } from '../../version';
import { RecoveryCodes } from './RecoveryCodes';
import { EmailVerify } from './EmailVerify';
import { SpamHint } from './SpamHint';

interface LoginScreenProps {
  canRegister: boolean;
  hasUsers: boolean;
  emailConfigured: boolean;
  initialError?: string;
  onAuthenticated: (username: string) => void;
}

type Mode = 'login' | 'register' | 'forgot' | 'codes';

// the username (not the password) is remembered on this device so it is pre-filled next time
const REMEMBER_KEY = 'remember_username';
const rememberedName = (): string => {
  try {
    return localStorage.getItem(REMEMBER_KEY) || '';
  } catch {
    return '';
  }
};

export const LoginScreen: React.FC<LoginScreenProps> = ({ canRegister, hasUsers, emailConfigured, initialError, onAuthenticated }) => {
  const [mode, setMode] = useState<Mode>(!hasUsers && canRegister ? 'register' : 'login');
  const [username, setUsername] = useState(rememberedName());
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string>(initialError || '');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [newCodes, setNewCodes] = useState<string[]>([]);
  const [savedCodes, setSavedCodes] = useState(false);
  const [email, setEmail] = useState('');
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  // "Forgot password": by e-mailed code (when the site can send mail) or by a saved recovery code
  const [method, setMethod] = useState<'email' | 'code'>(emailConfigured ? 'email' : 'code');
  const [emailSent, setEmailSent] = useState(false);
  const [emailCode, setEmailCode] = useState('');

  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';
  const byEmail = isForgot && method === 'email';

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
    setNotice('');
    setPassword('');
    setConfirm('');
    setRecoveryCode('');
    setEmailSent(false);
    setEmailCode('');
    setMethod(emailConfigured ? 'email' : 'code');
  };

  const remember = (name: string) => {
    try {
      localStorage.setItem(REMEMBER_KEY, name);
    } catch {
      /* private mode: ignore */
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const name = username.trim();

    if (isRegister) {
      if (!/^[A-Za-z0-9_.-]{3,32}$/.test(name)) {
        setError('Username: 3-32 characters (letters, numbers, . _ -)');
        return;
      }
      if (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.trim())) {
        setError('That e-mail address does not look right');
        return;
      }
    } else if (!name) {
      setError('Enter your username or e-mail');
      return;
    }

    // Forgot password by e-mail, step 1: ask the server to send the code
    if (byEmail && !emailSent) {
      setBusy(true);
      try {
        const res = await api.forgotEmail(name);
        setEmailSent(true);
        setNotice(res.message);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Something went wrong');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (isRegister || isForgot) {
      if (byEmail && emailCode.replace(/\D/g, '').length !== 6) {
        setError('Enter the 6-digit code from the e-mail');
        return;
      }
      if (isForgot && !byEmail && recoveryCode.replace(/[^A-Za-z0-9]/g, '').length !== 10) {
        setError('Enter one of your recovery codes (10 letters and numbers, like ABCDE-FGH23)');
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
    } else if (!password) {
      setError('Enter your username and password');
      return;
    }

    setBusy(true);
    try {
      if (byEmail) {
        await api.forgotEmailReset(name, emailCode, password);
        setMode('login');
        setPassword('');
        setConfirm('');
        setEmailCode('');
        setEmailSent(false);
        setNotice('Password changed. Sign in with the new password.');
      } else if (isForgot) {
        const res = await api.forgotReset(name, recoveryCode, password);
        setMode('login');
        setPassword('');
        setConfirm('');
        setRecoveryCode('');
        setNotice(
          res.remainingCodes <= 2
            ? `Password changed. Sign in with the new password. Only ${res.remainingCodes} recovery code(s) left: create new ones in Settings after signing in.`
            : 'Password changed. Sign in with the new password.'
        );
      } else if (isRegister) {
        const res = await api.register(name, password, email.trim());
        remember(res.username);
        setNewCodes(res.recoveryCodes);
        setPendingEmail(res.emailPending);
        setEmailVerified(false);
        setMode('codes');
      } else {
        const res = await api.login(name, password);
        remember(res.username);
        onAuthenticated(res.username);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const passwordField = (label: string, value: string, set: (v: string) => void, autoComplete: string) => (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-secondary-var">{label}</label>
      <div className="relative">
        <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary-var" />
        <input
          type={showPassword ? 'text' : 'password'}
          value={value}
          onChange={(e) => set(e.target.value)}
          autoComplete={autoComplete}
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
  );

  const heading =
    mode === 'codes'
      ? 'Your account is ready'
      : isForgot
        ? 'Reset your password'
        : isRegister
          ? hasUsers
            ? 'Create a new account'
            : 'Create your account to get started'
          : 'Sign in to open your ledger';
  const submitLabel = busy
    ? 'Please wait...'
    : byEmail && !emailSent
      ? 'Send code to my e-mail'
      : isForgot
        ? 'Reset password'
        : isRegister
          ? 'Create account'
          : 'Sign in';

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
            <p className="text-xs text-secondary-var">{heading}</p>
          </div>

          {mode === 'codes' ? (
            <div className="p-6 rounded-2xl glass-modal border border-theme space-y-4 shadow-2xl">
              <div className="flex items-center space-x-2 text-sm font-bold">
                <LifeBuoy className="w-5 h-5 text-[#EA3B35]" />
                <span>Your recovery codes</span>
              </div>
              <RecoveryCodes codes={newCodes} username={username.trim()} />
              {pendingEmail && (
                <div className="pt-3 border-t border-theme space-y-2">
                  <div className="flex items-center space-x-2 text-sm font-bold">
                    <Mail className="w-5 h-5 text-[#EA3B35]" />
                    <span>Confirm your e-mail</span>
                  </div>
                  <EmailVerify email={pendingEmail} onVerified={() => setEmailVerified(true)} />
                </div>
              )}
              <label className="flex items-start space-x-2 text-xs text-secondary-var cursor-pointer">
                <input
                  type="checkbox"
                  checked={savedCodes}
                  onChange={(e) => setSavedCodes(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded cursor-pointer"
                />
                <span>I saved my recovery codes in a safe place</span>
              </label>
              <button
                type="button"
                disabled={!savedCodes}
                onClick={() => onAuthenticated(username.trim())}
                className="btn btn-primary btn-lg w-full"
              >
                {pendingEmail && !emailVerified ? 'Skip e-mail for now and continue' : 'Continue to the app'}
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="p-6 rounded-2xl glass-modal border border-theme space-y-4 shadow-2xl">
              {notice && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}
              {error && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {isForgot && byEmail && (
                <p className="text-xs text-secondary-var leading-relaxed">
                  Enter your username or e-mail. We will e-mail you a <b className="text-primary-var">6-digit code</b> to set a new
                  password. Your data is not touched.
                </p>
              )}
              {isForgot && !byEmail && (
                <p className="text-xs text-secondary-var leading-relaxed">
                  Enter your username, one of the <b className="text-primary-var">recovery codes</b> you saved when you created your
                  account, and a new password. Your data is not touched.
                </p>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-secondary-var">{isRegister ? 'Username' : 'Username or e-mail'}</label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary-var" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    disabled={byEmail && emailSent}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="w-full glass-input rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none"
                  />
                </div>
              </div>

              {isRegister && emailConfigured && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-secondary-var">
                    E-mail <span className="font-normal">(optional, lets you reset a forgotten password)</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary-var" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="you@gmail.com"
                      className="w-full glass-input rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {byEmail && emailSent && <SpamHint />}

              {byEmail && emailSent && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-secondary-var">6-digit code from the e-mail</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={7}
                    value={emailCode}
                    onChange={(e) => setEmailCode(e.target.value)}
                    placeholder="123456"
                    className="w-full glass-input rounded-xl px-4 py-3 text-center text-lg font-mono tracking-[0.35em] focus:outline-none"
                  />
                </div>
              )}

              {isForgot && !byEmail && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-secondary-var">Recovery code</label>
                  <input
                    type="text"
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value)}
                    placeholder="ABCDE-FGH23"
                    autoComplete="off"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    className="w-full glass-input rounded-xl px-4 py-3 text-sm font-mono tracking-wider focus:outline-none"
                  />
                </div>
              )}

              {(!byEmail || emailSent) && passwordField(
                isForgot ? 'New password' : 'Password',
                password,
                setPassword,
                isRegister || isForgot ? 'new-password' : 'current-password'
              )}

              {(isRegister || (isForgot && (!byEmail || emailSent))) && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-secondary-var">
                    {isForgot ? 'Confirm new password' : 'Confirm password'}
                  </label>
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
                className="btn btn-primary btn-lg w-full"
              >
                {submitLabel}
              </button>

              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="w-full text-xs font-semibold text-secondary-var underline underline-offset-2 cursor-pointer"
                >
                  Forgot password?
                </button>
              )}

              {isForgot && emailConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    setMethod(byEmail ? 'code' : 'email');
                    setEmailSent(false);
                    setEmailCode('');
                    setError('');
                    setNotice('');
                  }}
                  className="w-full text-xs font-semibold text-secondary-var underline underline-offset-2 cursor-pointer"
                >
                  {byEmail ? 'Use a saved recovery code instead' : 'Use my e-mail instead'}
                </button>
              )}
              {byEmail && emailSent && (
                <button
                  type="button"
                  onClick={() => {
                    setEmailSent(false);
                    setEmailCode('');
                    setNotice('');
                  }}
                  className="w-full text-xs font-semibold text-secondary-var underline underline-offset-2 cursor-pointer"
                >
                  Send the code again
                </button>
              )}
              {isForgot && !byEmail && (
                <p className="text-[11px] text-secondary-var leading-relaxed">
                  No recovery codes? The person who runs this website can set a new password for you without deleting any data.
                </p>
              )}

              {(isForgot || (isRegister && hasUsers)) && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full text-xs font-semibold text-[#EA3B35] cursor-pointer"
                >
                  Back to sign in
                </button>
              )}

              {mode === 'login' && canRegister && hasUsers && (
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="w-full text-xs font-semibold text-[#EA3B35] cursor-pointer"
                >
                  Create a new account
                </button>
              )}
            </form>
          )}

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
