import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Users, Activity, Wifi, Smartphone, RefreshCw, Download, Search, KeyRound,
  Ban, CheckCircle2, Trash2, ShieldCheck, Copy, X, MapPin,
} from 'lucide-react';
import { api, ApiError } from '../../utils/api';
import type { AdminOverview, AdminUser } from '../../utils/api';
import { AdminEmailCard } from './AdminEmailCard';

/* ---------- client-side geo-IP (the server only stores the IP) ---------- */

type Geo = { label: string } | null;
const geoCache = new Map<string, Geo>();
const geoPending = new Map<string, Promise<Geo>>();

const isPrivateIp = (ip: string): boolean =>
  /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) || ip === '::1' || /^f[cd]/i.test(ip) || ip === 'localhost';

const lookupGeo = (ip: string): Promise<Geo> => {
  if (geoCache.has(ip)) return Promise.resolve(geoCache.get(ip) ?? null);
  const running = geoPending.get(ip);
  if (running) return running;
  const job = (async (): Promise<Geo> => {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,country`, { signal: ctrl.signal });
      clearTimeout(timer);
      const j = await res.json();
      if (!j || j.success === false) return null;
      const label = [j.city, j.country].filter(Boolean).join(', ');
      return label ? { label } : null;
    } catch {
      return null; // blocked / offline: fall back to showing only the IP
    }
  })().then(r => {
    geoCache.set(ip, r);
    geoPending.delete(ip);
    return r;
  });
  geoPending.set(ip, job);
  return job;
};

const LocationCell = React.memo(({ ip }: { ip: string | null }) => {
  const [geo, setGeo] = useState<Geo | undefined>(() => (ip && geoCache.has(ip) ? geoCache.get(ip) : undefined));
  useEffect(() => {
    if (!ip || isPrivateIp(ip)) return;
    let alive = true;
    void lookupGeo(ip).then(g => { if (alive) setGeo(g); });
    return () => { alive = false; };
  }, [ip]);
  if (!ip) return <span className="text-secondary-var">Unknown</span>;
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1 text-xs font-semibold text-primary-var truncate">
        <MapPin className="w-3 h-3 shrink-0 text-[#EA3B35]" />
        <span className="truncate">{geo ? geo.label : geo === null || isPrivateIp(ip) ? 'Location unavailable' : 'Locating…'}</span>
      </div>
      <div className="text-[11px] text-secondary-var font-mono truncate">{ip}</div>
    </div>
  );
});

/* ---------- helpers ---------- */

const parseUtc = (s: string | null): Date | null => {
  if (!s) return null;
  const d = new Date(s.endsWith('Z') ? s : `${s.replace(' ', 'T')}Z`);
  return isNaN(d.getTime()) ? null : d;
};

const fmtDate = (s: string | null): string => {
  const d = parseUtc(s);
  return d ? d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
};

const fmtAgo = (s: string | null): string => {
  const d = parseUtc(s);
  if (!d) return 'Never';
  const sec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (sec < 60) return 'Just now';
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} h ago`;
  if (sec < 86400 * 30) return `${Math.floor(sec / 86400)} d ago`;
  return fmtDate(s);
};

const PLATFORM_LABEL: Record<string, string> = {
  android: 'Android App', windows: 'Windows App', ios: 'iPhone / iOS', web: 'Desktop Browser', other: 'Other', unknown: 'Unknown',
};
const PLATFORM_COLOR: Record<string, string> = {
  android: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  windows: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
  ios: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
  web: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  other: 'bg-slate-500/15 text-secondary-var',
  unknown: 'bg-slate-500/15 text-secondary-var',
};

type StatusKey = 'online' | 'active' | 'suspended' | 'idle';
const statusOf = (u: AdminUser): StatusKey => (u.is_suspended ? 'suspended' : u.online ? 'online' : u.active_today ? 'active' : 'idle');
const STATUS_STYLE: Record<StatusKey, { text: string; cls: string }> = {
  online: { text: 'Online', cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  active: { text: 'Active', cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  suspended: { text: 'Suspended', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400' },
  idle: { text: 'Inactive', cls: 'bg-slate-500/15 text-secondary-var' },
};

const Kpi: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; hint?: string }> = ({ icon, label, value, hint }) => (
  <div className="glass-card rounded-2xl p-4 flex flex-col gap-1.5 min-w-0">
    <div className="flex items-center gap-2 text-secondary-var text-[11px] font-bold uppercase tracking-wide">
      <span className="text-[#EA3B35]">{icon}</span>
      <span className="truncate">{label}</span>
    </div>
    <div className="text-2xl font-extrabold text-primary-var leading-none">{value}</div>
    {hint && <div className="text-[11px] text-secondary-var truncate">{hint}</div>}
  </div>
);

type Confirm =
  | { kind: 'delete'; user: AdminUser }
  | { kind: 'reset'; user: AdminUser }
  | { kind: 'suspend'; user: AdminUser }
  | { kind: 'tempPassword'; user: AdminUser; password: string };

/* ---------- screen ---------- */

export const AdminScreen: React.FC = () => {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | StatusKey>('all');
  const [platform, setPlatform] = useState('all');
  const [busy, setBusy] = useState<string>('');
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [typed, setTyped] = useState('');
  const [newPw, setNewPw] = useState('');
  const [modalError, setModalError] = useState('');
  const noticeTimer = useRef<number | undefined>(undefined);

  const flash = (msg: string) => {
    setNotice(msg);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 4000);
  };

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      setData(await api.adminOverview());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => { if (!document.hidden) void load(true); }, 60000);
    return () => { window.clearInterval(t); window.clearTimeout(noticeTimer.current); };
  }, [load]);

  const users = data?.users ?? [];

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter(u => {
      if (filter !== 'all' && statusOf(u) !== filter) return false;
      if (platform !== 'all' && u.platform !== platform) return false;
      if (!q) return true;
      return u.username.toLowerCase().includes(q) || (u.last_login_ip || '').includes(q) || (u.recovery_email || '').toLowerCase().includes(q);
    });
  }, [users, query, filter, platform]);

  const platformSplit = useMemo(() => {
    const p = data?.stats.platforms ?? {};
    return (['android', 'windows', 'ios', 'web'] as const)
      .map(k => `${PLATFORM_LABEL[k].split(' ')[0]} ${p[k] ?? 0}`)
      .join(' · ');
  }, [data]);

  const closeConfirm = () => { setConfirm(null); setTyped(''); setNewPw(''); setModalError(''); };

  const run = async (key: string, job: () => Promise<void>) => {
    setBusy(key);
    setModalError('');
    try {
      await job();
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Something went wrong.';
      if (confirm) setModalError(msg); else setError(msg);
    } finally {
      setBusy('');
    }
  };

  const toggleRegistration = () => {
    if (!data) return;
    void run('reg', async () => {
      const r = await api.adminSetRegistration(!data.allow_registration);
      setData({ ...data, allow_registration: r.allow_registration });
      flash(r.allow_registration ? 'New registrations are now open.' : 'New registrations are now closed.');
    });
  };

  const backup = () => void run('backup', async () => {
    await api.adminBackupDb();
    flash('Backup downloaded. Keep it private: it contains every user’s data.');
  });

  const doSuspend = (u: AdminUser) => void run(`s${u.id}`, async () => {
    const r = await api.adminToggleSuspend(u.id);
    flash(r.is_suspended ? `${u.username} was suspended.` : `${u.username} was re-activated.`);
    closeConfirm();
    await load(true);
  });

  const doReset = (u: AdminUser) => void run(`r${u.id}`, async () => {
    const r = await api.adminResetPassword(u.id, newPw.trim() || undefined);
    await load(true);
    if (r.temporary_password) {
      setConfirm({ kind: 'tempPassword', user: u, password: r.temporary_password });
    } else {
      flash(`Password for ${u.username} was changed.`);
      closeConfirm();
    }
  });

  const doDelete = (u: AdminUser) => void run(`d${u.id}`, async () => {
    await api.adminDeleteUser(u.id, typed.trim());
    flash(`${u.username} and all their data were deleted.`);
    closeConfirm();
    await load(true);
  });

  const renderActions = (u: AdminUser) => (
    <div className="flex flex-wrap gap-1.5">
      <button className="btn btn-secondary btn-sm" disabled={u.is_admin} onClick={() => setConfirm({ kind: 'reset', user: u })} title="Reset password">
        <KeyRound className="w-3.5 h-3.5" /> <span>Reset</span>
      </button>
      <button className="btn btn-secondary btn-sm" disabled={u.is_admin} onClick={() => setConfirm({ kind: 'suspend', user: u })}>
        {u.is_suspended ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
        <span>{u.is_suspended ? 'Activate' : 'Suspend'}</span>
      </button>
      <button className="btn btn-danger btn-sm" disabled={u.is_admin} onClick={() => setConfirm({ kind: 'delete', user: u })}>
        <Trash2 className="w-3.5 h-3.5" /> <span>Delete</span>
      </button>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="w-5 h-5 text-[#EA3B35]" />
        <h1 className="text-lg font-extrabold text-primary-var">Admin panel</h1>
      </div>
      <p className="text-xs text-secondary-var -mt-2">
        Account information only. Nobody, including the admin, can see another user’s wallets or transactions here.
      </p>

      {notice && <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">{notice}</div>}
      {error && <div role="alert" className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">{error}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi icon={<Users className="w-4 h-4" />} label="Total users" value={data?.stats.total_users ?? '—'} hint={data ? `${data.stats.suspended} suspended` : undefined} />
        <Kpi icon={<Activity className="w-4 h-4" />} label="Active today" value={data?.stats.active_today ?? '—'} hint="Last 24 hours" />
        <Kpi icon={<Wifi className="w-4 h-4" />} label="Online now" value={data?.stats.online_now ?? '—'} hint={data ? `Seen in the last ${data.online_window_minutes} min` : undefined} />
        <Kpi icon={<Smartphone className="w-4 h-4" />} label="Platform split" value={<span className="text-sm leading-tight block">{data ? platformSplit : '—'}</span>} />
      </div>

      <div className="glass-card rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <label className="flex items-center gap-3 cursor-pointer select-none">
          <button
            type="button"
            role="switch"
            aria-checked={!!data?.allow_registration}
            disabled={!data || busy === 'reg'}
            onClick={toggleRegistration}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${data?.allow_registration ? 'bg-[#EA3B35]' : 'bg-slate-400/50'}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${data?.allow_registration ? 'translate-x-5' : ''}`} />
          </button>
          <span className="text-xs font-semibold text-primary-var">Allow new registrations</span>
        </label>
        <div className="flex gap-2">
          <button className="btn btn-secondary btn-sm" onClick={backup} disabled={busy === 'backup'}>
            <Download className="w-3.5 h-3.5" /> <span>{busy === 'backup' ? 'Preparing…' : 'Download DB backup'}</span>
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> <span>Refresh</span>
          </button>
        </div>
      </div>

      <AdminEmailCard mail={data?.mail} />

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-secondary-var pointer-events-none" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search username, e-mail or IP"
            className="glass-input w-full rounded-xl pl-9 pr-3 py-2.5 text-sm"
          />
        </div>
        <select value={filter} onChange={e => setFilter(e.target.value as 'all' | StatusKey)} className="glass-input rounded-xl px-3 py-2.5 text-sm" aria-label="Status filter">
          <option value="all">All statuses</option>
          <option value="online">Online</option>
          <option value="active">Active today</option>
          <option value="idle">Inactive</option>
          <option value="suspended">Suspended</option>
        </select>
        <select value={platform} onChange={e => setPlatform(e.target.value)} className="glass-input rounded-xl px-3 py-2.5 text-sm" aria-label="Platform filter">
          <option value="all">All platforms</option>
          <option value="android">Android App</option>
          <option value="windows">Windows App</option>
          <option value="ios">iPhone / iOS</option>
          <option value="web">Desktop Browser</option>
        </select>
      </div>

      {/* Desktop table */}
      <div className="hidden md:block glass-card rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-secondary-var uppercase tracking-wide text-[10px] border-b border-theme">
              <th className="p-3">User</th><th className="p-3">Status</th><th className="p-3">Platform</th>
              <th className="p-3">Location / IP</th><th className="p-3">Joined</th><th className="p-3">Last active</th><th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.map(u => {
              const st = STATUS_STYLE[statusOf(u)];
              return (
                <tr key={u.id} className="border-b border-theme last:border-0 align-middle">
                  <td className="p-3">
                    <div className="font-bold text-primary-var flex items-center gap-1.5">{u.username}{u.is_admin && <span className="px-1.5 py-0.5 rounded bg-[#EA3B35]/15 text-[#EA3B35] text-[9px] font-extrabold">ADMIN</span>}</div>
                    {u.recovery_email && <div className="text-[11px] text-secondary-var truncate max-w-[14rem]">{u.recovery_email}</div>}
                  </td>
                  <td className="p-3"><span className={`px-2 py-1 rounded-full text-[10px] font-bold ${st.cls}`}>{st.text}</span></td>
                  <td className="p-3"><span className={`px-2 py-1 rounded-full text-[10px] font-bold whitespace-nowrap ${PLATFORM_COLOR[u.platform] || PLATFORM_COLOR.other}`}>{u.last_device || PLATFORM_LABEL[u.platform]}</span></td>
                  <td className="p-3 max-w-[14rem]"><LocationCell ip={u.last_login_ip} /></td>
                  <td className="p-3 whitespace-nowrap text-secondary-var">{fmtDate(u.created_at)}</td>
                  <td className="p-3 whitespace-nowrap text-secondary-var">{fmtAgo(u.last_active_at)}</td>
                  <td className="p-3">{renderActions(u)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-3">
        {visible.map(u => {
          const st = STATUS_STYLE[statusOf(u)];
          return (
            <div key={u.id} className="glass-card rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-sm text-primary-var flex items-center gap-1.5 flex-wrap">{u.username}{u.is_admin && <span className="px-1.5 py-0.5 rounded bg-[#EA3B35]/15 text-[#EA3B35] text-[9px] font-extrabold">ADMIN</span>}</div>
                  {u.recovery_email && <div className="text-[11px] text-secondary-var truncate">{u.recovery_email}</div>}
                </div>
                <span className={`px-2 py-1 rounded-full text-[10px] font-bold shrink-0 ${st.cls}`}>{st.text}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${PLATFORM_COLOR[u.platform] || PLATFORM_COLOR.other}`}>{u.last_device || PLATFORM_LABEL[u.platform]}</span>
              </div>
              <LocationCell ip={u.last_login_ip} />
              <div className="flex justify-between text-[11px] text-secondary-var">
                <span>Joined {fmtDate(u.created_at)}</span><span>Active {fmtAgo(u.last_active_at)}</span>
              </div>
              {renderActions(u)}
            </div>
          );
        })}
      </div>

      {!loading && visible.length === 0 && (
        <div className="glass-card rounded-2xl p-8 text-center text-xs text-secondary-var">No users match your filters.</div>
      )}

      {confirm && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={closeConfirm}>
          <div className="glass-modal rounded-2xl border border-theme p-5 w-full max-w-sm space-y-3 shadow-2xl" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm font-extrabold text-primary-var">
                {confirm.kind === 'delete' && `Delete ${confirm.user.username}?`}
                {confirm.kind === 'reset' && `Reset password for ${confirm.user.username}`}
                {confirm.kind === 'suspend' && (confirm.user.is_suspended ? `Activate ${confirm.user.username}?` : `Suspend ${confirm.user.username}?`)}
                {confirm.kind === 'tempPassword' && 'Temporary password'}
              </h2>
              <button onClick={closeConfirm} aria-label="Close" className="p-1 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            {confirm.kind === 'delete' && (
              <>
                <p className="text-xs text-secondary-var">This permanently deletes the account and all of its wallets and transactions. It cannot be undone. Type <b className="text-primary-var">{confirm.user.username}</b> to confirm.</p>
                <input value={typed} onChange={e => setTyped(e.target.value)} className="glass-input w-full rounded-xl px-3 py-2.5 text-sm" autoFocus autoCapitalize="off" autoCorrect="off" />
                {modalError && <p className="text-xs text-rose-500 font-semibold">{modalError}</p>}
                <button className="btn btn-danger w-full" disabled={typed.trim().toLowerCase() !== confirm.user.username.toLowerCase() || busy === `d${confirm.user.id}`} onClick={() => doDelete(confirm.user)}>
                  <Trash2 className="w-4 h-4" /> <span>Delete permanently</span>
                </button>
              </>
            )}

            {confirm.kind === 'reset' && (
              <>
                <p className="text-xs text-secondary-var">Leave the field empty to generate a temporary password, or type a new one (at least 8 characters). The user is signed out on all devices.</p>
                <input value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="Auto-generate" className="glass-input w-full rounded-xl px-3 py-2.5 text-sm" autoCapitalize="off" autoCorrect="off" />
                {modalError && <p className="text-xs text-rose-500 font-semibold">{modalError}</p>}
                <button className="btn btn-primary w-full" disabled={busy === `r${confirm.user.id}`} onClick={() => doReset(confirm.user)}>
                  <KeyRound className="w-4 h-4" /> <span>Reset password</span>
                </button>
              </>
            )}

            {confirm.kind === 'suspend' && (
              <>
                <p className="text-xs text-secondary-var">
                  {confirm.user.is_suspended
                    ? 'The user will be able to sign in again.'
                    : 'The user is blocked immediately and sees a message to contact the administrator. Their data is kept.'}
                </p>
                {modalError && <p className="text-xs text-rose-500 font-semibold">{modalError}</p>}
                <button className={`btn w-full ${confirm.user.is_suspended ? 'btn-primary' : 'btn-danger'}`} disabled={busy === `s${confirm.user.id}`} onClick={() => doSuspend(confirm.user)}>
                  {confirm.user.is_suspended ? 'Activate account' : 'Suspend account'}
                </button>
              </>
            )}

            {confirm.kind === 'tempPassword' && (
              <>
                <p className="text-xs text-secondary-var">Shown only once. Give it to <b className="text-primary-var">{confirm.user.username}</b> privately and ask them to change it after signing in.</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 glass-input rounded-xl px-3 py-2.5 text-sm font-mono break-all" style={{ userSelect: 'text' }}>{confirm.password}</code>
                  <button className="btn btn-secondary btn-sm" aria-label="Copy" onClick={() => { void navigator.clipboard?.writeText(confirm.password).then(() => flash('Copied.')).catch(() => undefined); }}>
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button className="btn btn-primary w-full" onClick={closeConfirm}>Done</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
