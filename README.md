
<div align="center">

<img src="assets/icon.png" alt="Expense Tracker Logo" width="110" />

# Expense Tracker

**Your money in one private place: bank accounts, bKash / Nagad / Rocket, cash, DPS and savings.**
Works on Android, iPhone, laptop browser, and as a standalone Windows desktop app with the same data.

<p align="center">
  <a href="https://github.com/anonk38/expense-tracker/releases/latest/download/ExpenseTracker.apk">
  <img src="assets/btn-android.svg" alt="Download for Android (.apk)" height="62" />
</a>
  &nbsp;&nbsp;
  <a href="https://github.com/anonk38/expense-tracker/releases/latest/download/ExpenseTracker.msi">
    <img src="assets/btn-windows.svg" alt="Download for Windows (.msi)" height="62" />
  </a>
</p>

![Version](https://img.shields.io/badge/Version-14-10B981?style=for-the-badge)
![Android](https://img.shields.io/badge/Android-.apk_Installer-3DDC84?style=for-the-badge&logo=android&logoColor=white)
![Windows](https://img.shields.io/badge/Windows-.msi_Installer-0078D4?style=for-the-badge&logo=windows&logoColor=white)
![Python](https://img.shields.io/badge/Flask-SQLite-3776AB?style=for-the-badge&logo=python&logoColor=white)
![React](https://img.shields.io/badge/React_19-Vite_·_Tailwind-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?style=for-the-badge)
![License](https://img.shields.io/badge/License-Apache_2.0-green?style=for-the-badge)

</div>

> **Current release: Version 14** (see [CHANGELOG.md](CHANGELOG.md) for what changed in every version, with before / after).

## Contents
1. [Features](#features)
2. [How it works](#how-it-works)
3. [Project structure](#project-structure)
4. [Run it locally](#run-it-locally)
5. [Deploy on PythonAnywhere](#deploy-on-pythonanywhere)
6. [Download & install](#download--install)
7. [Updating to a new version](#updating-to-a-new-version)
8. [Configuration](#configuration)
9. [API](#api)
10. [Forgot password](#forgot-password)
11. [Mobile banking charges](#mobile-banking-charges)
12. [Security and backups](#security-and-backups)
13. [Version history](#version-history)
14. [Credits and license](#credits-and-license)

## Features

**Wallets**
- Wallet types: Bank Account, **Mobile Banking** (quick presets for **bKash, Nagad, Rocket, Upay**), Cash,
  **DPS / Fixed Deposit**, Savings, Investment, Credit Card.
- **20 new Wallet Card designs** for a personalized dashboard look.
- **Edit** any wallet: name, provider, type, colour, balance, "exclude from net balance".
- **Reorder** wallets, and rearrange whole sections (for example Savings first, then Bank, then Mobile Banking).
  Each section shows its own total.

**Transactions**
- **Mobile banking charges added automatically:** choose *Send Money*, *Cash Out* or *NPSB* on a bKash / Nagad / Rocket / Upay wallet
  and the charge is saved as a separate expense (rates editable in Settings, see below).
- Income and expenses with categories, tags, notes, dates; the amount field accepts maths (`120*3+50`).
- **Edit and delete** any transaction from Home, History or a wallet's details (pencil / trash buttons, or tap the row), including moving it to a different wallet. Balances are recalculated.
- Transfers between wallets, which can also be edited (wallets, amount, date, note) or deleted (both sides together).
- Search and filter by type, category, wallet and date range.

**Planning and insight**
- Planned / recurring payments (daily, weekly, monthly, yearly) with pay and skip.
- Debts and receivables with partial settlement.
- Analytics and budget limit (weekly, monthly or custom).

**Admin panel (administrator only)**
- Dashboard with Total Users, Active Today, Online Now and platform split (Android / Windows / iPhone / Browser).
- Searchable user list with status, platform, location (city, country), IP, joined and last-active time.
- Reset a password, suspend / activate or delete an account, switch new registrations on or off, download a database backup.
- Account information only: the admin can never see anybody's wallets or transactions. The first registered account becomes the admin.

**Everywhere**
- Private **login** with **Forgot password** recovery (one-time recovery codes + optional Email OTP via Gmail / Brevo).
- The same data on every device (automatic sync, offline friendly).
- Standalone **Android app** (`.apk`) and **Windows desktop app** (`.msi`), plus iPhone and laptop browser layouts, improved **Dark Mode** UI consistency, privacy mask, 4-digit PIN lock.
- Export JSON / CSV / PDF, import JSON backups.

## How it works


```

Android App (.apk) ─┐
Windows App (.msi) ─┤                    ┌────────────────────────────┐
iPhone (PWA)       ─├──  HTTPS  ───────► │ Flask (app.py) on          │
Laptop browser     ─┘   JSON API         │ PythonAnywhere             │
│  • login (sessions)        │
React app (built into static_dist/)      │  • /api/state  ◄── SQLite  │
served by the same Flask app             │    one ledger per user     │
└────────────────────────────┘

```

- The React app keeps a local copy for offline use and sends every change to the server about a second later.
- Other devices pick up changes when opened, every 20 seconds, and when the connection returns.
- If two devices edited while apart, the app asks which version to keep.
- PIN lock, dark mode and the privacy mask are per device and are not synced.

## Project structure


```

app.py                      Flask app: JSON API + serves the built frontend
wsgi_pythonanywhere.py      Contents for the PythonAnywhere WSGI file
requirements.txt            Python dependency (Flask)
CHANGELOG.md                Every version, with before / after
assets/                     App icon and README download buttons
.github/workflows/          GitHub Action that builds the frontend into static_dist/
static_dist/                Built website (created by the Action, do not edit by hand)
instance/                   Created at runtime: SQLite database + secret key (never committed)
frontend/                   React 19 + Vite + Tailwind + TypeScript source
src/version.ts            Version number shown in the app
src/context/AppContext.tsx  App state, wallet / transaction logic, server sync
src/utils/walletTypes.ts  Wallet types, sections, bKash/Nagad/Rocket presets, ordering helpers
src/components/           screens, modals, layout, login

```

## Run it locally

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py                                           # API on [http://127.0.0.1:5000](http://127.0.0.1:5000)

cd frontend && npm install && npm run dev               # app on http://localhost:5173 (proxies /api)

```

## Deploy on PythonAnywhere

1. Push this repository to GitHub (branch `main`). In **Settings → Actions → General → Workflow permissions**
choose *Read and write permissions*. The **Build frontend** action builds the site into `static_dist/` and commits it.
2. In a PythonAnywhere **Bash console**:
```bash
git clone [https://github.com/YOUR_USER/YOUR_REPO.git](https://github.com/YOUR_USER/YOUR_REPO.git) expense-tracker-web
cd expense-tracker-web
mkvirtualenv --python=/usr/bin/python3.12 expense-venv     # a Python version your account offers
pip install -r requirements.txt
ls static_dist                                              # index.html must be there

```


3. **Web** tab → *Add a new web app* → *Manual configuration* (same Python version).
* Virtualenv: `/home/YOUR_USERNAME/.virtualenvs/expense-venv`
* WSGI file: replace its content with `wsgi_pythonanywhere.py` and set `PROJECT_DIR`
* Turn on **Force HTTPS**


4. Press **Reload**, open `https://YOUR_USERNAME.pythonanywhere.com` and create your account
(the first account is the owner; registration then closes).

## Download & install

* **Android App (`.apk`):**
1. [Download `ExpenseTracker.apk`](https://github.com/anonk38/expense-tracker/releases/latest/download/ExpenseTracker.apk) from the latest Release.
2. Open the downloaded `.apk` file on your phone to install.
3. **Note:** If Android asks for permission, enable **Install unknown apps** (or tap **Install anyway** if Google Play Protect prompts).


* **Windows Desktop App (`.msi`):**
1. [Download `ExpenseTracker.msi`](https://github.com/anonk38/expense-tracker/releases/latest/download/ExpenseTracker.msi) from the latest Release.
2. Double-click the `.msi` file to install it like a regular Windows app.
3. **Note:** If Windows shows a *"Windows protected your PC"* SmartScreen warning, click **More info** → **Run anyway**.
4. Once installed, it opens in its own standalone window and automatically stays synced with the live web app.


* **iPhone:** open the site in **Safari**, tap Share, then **Add to Home Screen**.
* **Laptop browser:** use the browser, or Chrome / Edge → *Install app*.

## Updating to a new version

1. Replace the project files in your repository with the new version and push to GitHub.
2. Wait for the **Build frontend** action (Actions tab) to finish; it commits the new `static_dist/`.
3. PythonAnywhere Bash console: `bash ~/deploy.sh` (finds the folder your site runs from, matches it to GitHub, reloads the site
and prints a report). Copy `deploy.sh` from this repository to your home folder once: `cp ~/expense-tracker-web/deploy.sh ~/deploy.sh`.
Without the script: `cd ~/expense-tracker-web && git pull`
4. **Web** tab → **Reload**. On iPhone, close and reopen the app once. (Windows & Android app users receive web updates automatically.)

Your data is stored on the server in `instance/expense_tracker.db` and is not touched by updates.
See [CHANGELOG.md](CHANGELOG.md) for upgrade notes of each version.

## Configuration

Optional environment variables (set them in the WSGI file):

| Variable | Meaning |
| --- | --- |
| `SECRET_KEY` | Session signing key. If unset, one is generated once into `instance/secret_key`. |
| `DATABASE_PATH` | Location of the SQLite file (default `instance/expense_tracker.db`). |
| `ALLOW_REGISTRATION=1` | Let anyone create an account (each user has a private ledger). Default: only the first account. The admin panel switch overrides this once it has been used. |
| `CSP_DISABLE=1` | Emergency switch: turns the Content-Security-Policy header off. |
| `SITE_URL` | Optional full address for link previews, e.g. `https://yourname.pythonanywhere.com` (default: detected). |
| `MAIL_USER` / `MAIL_PASSWORD` | Gmail address and 16-character App Password for Forgot Password OTP emails. |
| `BREVO_API_KEY` / `MAIL_FROM` | Brevo HTTPS API credentials for Forgot Password OTP emails (alternative to Gmail). |

## API

| Method and path | Purpose |
| --- | --- |
| `GET /api/me` | Login status and whether registration is open |
| `POST /api/register`, `/api/login`, `/api/logout` | Account and session |
| `POST /api/change-password` | Change password |
| `GET /api/state[?since=N]` | Download the ledger and its version |
| `PUT /api/state` | Save the ledger (rejected with 409 if another device saved first) |
| `GET /api/health` | Health check, returns the app version |
| `GET /api/admin/overview` | Admin only: user list and statistics (account information, never ledgers) |
| `POST /api/admin/users/<id>/toggle-suspend`, `/reset-password` | Admin only: suspend / activate, reset a password |
| `DELETE /api/admin/users/<id>` | Admin only: delete an account (needs the username as confirmation) |
| `POST /api/admin/settings` | Admin only: allow or close new registrations |
| `GET /api/admin/backup-db` | Admin only: download a database backup |

## Forgot password

* **Recovery codes.** Every account gets 8 one-time codes when it is created (and can make new ones in *Settings > Account & Sync*).
On the sign-in page tap **Forgot password?**, enter the username, one code and a new password. Data is never touched.
Save the codes somewhere safe, not only on the phone.
* **E-mail OTP (optional).** To let users reset a password with an e-mailed code, add ONE of these to the PythonAnywhere WSGI file (examples are in `wsgi_pythonanywhere.py`), then press **Reload**:
* **A) Gmail** (free PythonAnywhere accounts may only send through Gmail): turn on 2-step verification, create an *App password* at `https://myaccount.google.com/apppasswords`, then set `os.environ["MAIL_USER"]` and `os.environ["MAIL_PASSWORD"]`.
* **B) Brevo** (HTTPS API, free plan ~300 mails/day): create an API key, verify a sender address, then set `os.environ["BREVO_API_KEY"]` and `os.environ["MAIL_FROM"]`.
* **Check it:** *Admin Panel > E-mail delivery > Send test e-mail* shows the provider and explains setup errors. To stop mails landing in Spam, use Brevo with **your own authenticated domain** (a `@gmail.com` sender is weak). Step by step: [docs/EMAIL_SETUP.md](docs/EMAIL_SETUP.md).
* Test in *Settings > Account & Sync > Recovery e-mail*. If the code does not arrive, check the spam folder and the server error log on the PythonAnywhere Web tab.


* **Forgot the username?** The sign-in page pre-fills it on devices you used before. Otherwise the owner can list names (below).
* **Lost the codes too?** The person who runs the site fixes it in a PythonAnywhere Bash console, without losing data:
```bash
cd ~/expense-tracker-web
workon expense-venv                       # your virtualenv name
python reset_password.py --list           # shows the usernames
python reset_password.py YOUR_USERNAME    # asks for a new password (hidden typing)

```


If you set `DATABASE_PATH` in the WSGI file, run `export DATABASE_PATH=...` with the same path first.

## Mobile banking charges

Select a Mobile Banking wallet (or any wallet named bKash, Nagad, Rocket or Upay) in **Log Transaction** or **Transfer Funds**
and a *transaction type* box appears. For a transaction you already logged, open it with the pencil button and add the charge there.
The charge is calculated from the amount, can be overwritten, and is saved as an expense in **Fees & Charges**.
Default rates (editable in *Settings → Mobile Banking Charges*; operators change them, so check your provider):

| Provider | Send Money | Cash Out | NPSB / bank |
| --- | --- | --- | --- |
| bKash | Tk 5 (free up to Tk 50) | 1.85% agent, 1.395% Priyo agent, 1.49% ATM | 0.85% |
| Nagad | Tk 5 | 1.25% app, 1.5% USSD | 1.5% |
| Rocket | free | 1.8% agent, 0.9% ATM | 0.85% |
| Upay | free | 1.4% agent, 0.8% ATM | 0.85% |

## Security and backups

* Passwords are hashed (PBKDF2-SHA256); sessions use an HttpOnly, Secure, SameSite `__Host-` cookie; login and API rate limits;
strict Content-Security-Policy and security headers; same-origin + CSRF-header checks; validated imports; no `eval`.
The full audit and your own to-do list are in [SECURITY.md](SECURITY.md).
* The admin panel stores each user's last IP address, device name and activity time; the location lookup runs in the admin's browser via `ipwho.is`. The admin's *Download DB backup* contains every ledger and all password hashes, so keep it private.
* Back up `instance/expense_tracker.db` (download it from the PythonAnywhere Files tab) and use *Export JSON* in the app now and then.
* Forgot the password? In a Bash console: `sqlite3 instance/expense_tracker.db "DELETE FROM users;"`, register again, then import your JSON backup.

## Version history

| Version | Summary |
| --- | --- |
| **14** | Phone and tablet layout fixes, Spam hint, admin **Send test e-mail**, Brevo setup guide ([docs/EMAIL_SETUP.md](docs/EMAIL_SETUP.md)) |
| **12** | **Admin panel** (users, online / active, platform, location, suspend / reset / delete, registration switch, DB backup); phone and Windows-app scroll fixes (no cropping, every tab opens at the top, faster tab switching) |
| **11** | Windows desktop app (`.msi`), Android app (`.apk`), Gmail/Brevo Email OTP for Forgot Password, improved Dark Mode consistency, 20 new Wallet Card designs |
| **10** | Forgot password with recovery codes, remembered username, owner reset tool |
| **9** | Link preview card when the site address is shared in WhatsApp / Messenger / Facebook |
| **8** | Security hardening (18-point audit), see [SECURITY.md](SECURITY.md) |
| **7** | Phone layout fixes in the Log Transaction form |
| **6** | Charge box for every bKash / Nagad / Rocket / Upay wallet; add a charge to an already logged transaction |
| **5** | Automatic mobile banking charges (Send Money, Cash Out, NPSB), editable rates |
| **4** | Edit / delete transactions on every screen, editable transfers |
| **3** | Edit and reorder wallets, mobile banking (bKash, Nagad, Rocket, Upay), DPS, rearrangeable sections |
| **2** | Edit and delete transactions |
| **1** | Flask + SQLite backend, login, device sync, phone app |

Details and before / after tables: [CHANGELOG.md](CHANGELOG.md).

## License and credits

Created and maintained by **anonk38**: [Facebook profile](https://www.facebook.com/anonk3814) · [GitHub](https://github.com/anonk38).

This project is released under the Apache License 2.0, see [LICENSE](LICENSE) and [NOTICE](NOTICE).
