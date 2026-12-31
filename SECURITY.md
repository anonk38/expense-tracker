# Security

Audit of **Expense Tracker Web (Version 8)** against the 18-point "vibe code security" checklist, plus what you
still have to do yourself. Re-run this list before every release.

## Checklist

| # | Check | Status | What was done / where |
|---|---|---|---|
| 1 | **API keys** | OK | The app uses no third-party API keys. It cannot call other websites anyway: the Content-Security-Policy allows connections to its own server only (`connect-src 'self'`). |
| 2 | **.env / secrets** | OK | The session key comes from the `SECRET_KEY` environment variable or is generated once into `instance/secret_key` (file mode 600). `.gitignore` excludes `instance/`, `.env*`, `*.db`, `*.key`, `*.pem`, `*secret*`. |
| 3 | **Admin** | OK | There are no admin pages or roles. The only privileged action, creating accounts, is closed after the first account (`ALLOW_REGISTRATION=1` opens it on purpose). |
| 4 | **Login** | Improved | Hashed passwords (PBKDF2-SHA256), login lock after 8 wrong tries per username (10 min) and 30 tries per IP, same error for unknown user and wrong password, equal timing for both, sessions end on password change (other devices are signed out), cookie is `__Host-`, Secure, HttpOnly, SameSite=Lax. |
| 5 | **Own data only** | OK | Every data call needs a login and reads the user id from the signed session, never from the URL or request body, so one user can never reach another user's ledger (tested). |
| 6 | **Forms / input** | Improved | Server validates usernames, password length (8-128), common-password list, ledger structure (lists of objects, max 50,000 items, max 8 MB). Backup files are cleaned record by record before import (type, length and colour checks, 5 MB limit). CSV export neutralises spreadsheet formulas (`=`, `+`, `-`, `@`). |
| 7 | **XSS** | Improved | React escapes everything; the code has no `dangerouslySetInnerHTML`, `innerHTML` or `eval`. The amount field used `new Function()`; it now uses a small safe parser. A strict Content-Security-Policy (`script-src 'self'`) blocks injected scripts. |
| 8 | **Rate limits** | Improved | 600 API calls / 5 min per IP, login 30 / 10 min per IP, sign-up 5 / hour per IP, saving 240 / 10 min per user, password change 10 / hour. |
| 9 | **Endpoints** | OK | All data endpoints need login. `/api/health` is public and shows only the version number. Errors return a short JSON message, never a stack trace. |
| 10 | **CORS** | OK | No CORS headers are sent, so other websites cannot read the API. Write requests must be same-origin (`Origin` header checked) and carry the `X-Requested-With` header (CSRF protection). |
| 11 | **Security headers** | Improved | Content-Security-Policy, Strict-Transport-Security, X-Frame-Options DENY, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener/Resource-Policy, `Cache-Control: no-store` on API answers. |
| 12 | **Debug off** | OK | Debug mode exists only when you start `python app.py` on your own computer. On PythonAnywhere `DEBUG` is forced off; unexpected errors are logged on the server and the visitor sees "Server error". |
| 13 | **Updates** | Improved | Dependabot (`.github/dependabot.yml`) opens weekly update requests for npm, pip and GitHub Actions. The `xlsx` library (known vulnerabilities, no longer needed) was removed. |
| 14 | **Clean up** | Improved | Removed leftover desktop (Electron) code, the unused spreadsheet library and `global.d.ts`. Download links are released after use. |
| 15 | **Files** | Improved | The server only serves files from `static_dist/`, never dot-files (`.git`, `.env`), and path tricks like `../app.py` get the app page (tested). Uploaded backups are limited to 5 MB and validated. |
| 16 | **Database** | Improved | All SQL uses `?` placeholders (no injection). The database file is mode 600 and `instance/` mode 700. Foreign keys are enforced. Older databases are upgraded automatically. |
| 17 | **Passwords** | Improved | PBKDF2-SHA256 with Werkzeug's default work factor, never stored or logged in plain text, minimum 8 / maximum 128 characters, common passwords refused, changing the password signs out every other device. **Forgot password** works with one-time recovery codes: random, stored only as a keyed hash, single use, rate limited and locked after repeated wrong guesses, same answer for unknown users, and a reset signs out all devices. |
| 18 | **Git** | OK | No secrets are in the repository (scanned). The GitHub Action uses only the built-in `GITHUB_TOKEN`. If you ever committed `instance/` or a key by mistake: remove it from the repo and change `SECRET_KEY` and your passwords. |

Version 12 note: the **admin panel** (`/api/admin/*`) is reachable only by the admin account (everyone else gets 404) and returns account metadata only, never ledgers. The server stores each user's last IP address, device label and activity time; the admin's browser sends those IPs to `ipwho.is` for a city/country lookup (the only extra address allowed in the CSP). The **DB backup contains every ledger and all password hashes**: keep it private and never upload it to GitHub.

Version 11 note: **Forgot password by e-mail** uses 6-digit codes (hashed, 15 minutes, single use, 5 guesses, rate limited, same answer for unknown accounts); the e-mail must be confirmed first; mail credentials are read from environment variables only.

Version 9 note: the page tells search engines not to list it (`noindex`, `robots.txt`), and the address placed in the link-preview
tags is validated and HTML-escaped, so a forged `Host` header cannot inject anything.

Version 13 note: `POST /api/admin/test-email` is admin only (everyone else gets 404), needs the CSRF header, is rate limited (5 per
10 minutes) and its answers never contain the API key or password; error hints are short and secret-free. The mail code is only
ever sent to the address on the verified account (or the address the admin types into the test box). Mail logs record the error type,
never the code or the message. The phone/tablet CSS changes add no scripts or external requests, so the Content-Security-Policy is unchanged.

## What only you can do

0. **Save your recovery codes** (Settings > Account & Sync > Recovery codes) in a safe place that is not only your phone.

1. Keep **Force HTTPS** switched on in the PythonAnywhere *Web* tab.
2. Use a long, unique password for the app, and turn on **two-factor login** for your GitHub and PythonAnywhere accounts.
3. Keep the GitHub repository **private**, and never upload `instance/`, `.env` or the database.
4. Update regularly: merge Dependabot's pull requests, then deploy (`bash ~/deploy.sh`).
5. Back up `instance/expense_tracker.db` and use *Export JSON* now and then.
6. Do not set `ALLOW_REGISTRATION=1` unless you want other people to create accounts.

## Known limits (honest list)

- The **PIN lock** is a screen lock for convenience, not encryption. Anyone who can open your phone's browser data could read the local copy. Log out on shared devices (logging out deletes the local copy).
- The rate limiter keeps its counters in memory, per server process; they reset when the site is reloaded. The per-username login lock is stored in the database and survives reloads.
- Your financial data is stored on the server unencrypted (like any normal web app). Protect your PythonAnywhere account accordingly.
- If the strict Content-Security-Policy ever blocks a feature on your site, set `CSP_DISABLE=1` in the WSGI file as an emergency switch and tell me which feature broke.

## Reporting a problem

Open a private note to the owner of the repository; do not post security problems publicly.
