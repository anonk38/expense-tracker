# Expense Tracker Web

The Expense Tracker (React) as a private web app: **Flask + SQLite backend**, login, data synced across your
iPhone and laptop, installable on the iPhone home screen (PWA). Built to run on **PythonAnywhere**.

```
app.py                      Flask app: JSON API + serves the built frontend
wsgi_pythonanywhere.py      WSGI file contents for PythonAnywhere
requirements.txt            Python dependency (Flask)
frontend/                   React + Vite + Tailwind source
static_dist/                Built frontend (created by `npm run build` / the GitHub Action)
.github/workflows/          Builds the frontend automatically when you push
```

## What you get

- Every feature of the desktop app: wallets and cards, transactions with inline math (`120*1.05+50`), transfers,
  planned/recurring payments, debts and receivables, analytics, privacy mask, PIN lock, dark mode,
  JSON/CSV/PDF export and import (including Android backups), custom categories.
- **Login** (passwords hashed, session cookie, brute-force lockout). The first account you create becomes the owner;
  registration then closes (set `ALLOW_REGISTRATION=1` to let others sign up; each user has a private ledger).
- **Sync**: the ledger is stored on the server per user. Changes save within a second, other devices pick them up
  when you open the app (and every 20 s). Offline? It keeps working from a local copy and syncs when back online.
  If two devices edited while apart, you are asked which version to keep.
- Phone layout (bottom tab bar), installable PWA with icon, full-screen mode, safe areas.
- PIN lock, dark mode and the privacy mask are per device (they are not synced).

## Deploy on PythonAnywhere (from GitHub)

1. Push this folder to your GitHub repo (branch `main`). The **Build frontend** action runs and commits `static_dist/`.
   (Check the *Actions* tab; if it cannot push, enable *Settings → Actions → General → Workflow permissions → Read and write*.)
2. On PythonAnywhere open a **Bash console**:
   ```bash
   git clone https://github.com/YOUR_USER/YOUR_REPO.git expense-tracker-web
   cd expense-tracker-web
   mkvirtualenv --python=/usr/bin/python3.12 expense-venv   # use a Python version your account offers
   pip install -r requirements.txt
   ```
   (Private repo: use a GitHub personal access token as the password, or a deploy key.)
3. **Web** tab → *Add a new web app* → *Manual configuration* → pick the same Python version.
   - *Virtualenv*: `/home/YOUR_USERNAME/.virtualenvs/expense-venv`
   - *WSGI configuration file*: replace its contents with `wsgi_pythonanywhere.py` and set `PROJECT_DIR`.
   - Turn on **Force HTTPS**.
4. Click **Reload**, open `https://YOUR_USERNAME.pythonanywhere.com`, and create your account.

**Updating later:** push to GitHub, wait for the Action to finish, then in a Bash console
`cd expense-tracker-web && git pull`, and press **Reload** on the Web tab.

Your data lives in `instance/expense_tracker.db` (not in Git). Back it up now and then (download the file, or use
the app's JSON export). Each PythonAnywhere web app needs its own web-app slot; free accounts have one.

## Install on iPhone / laptop

- **iPhone**: open the site in **Safari** → Share → **Add to Home Screen**. Sign in once; it stays signed in.
- **Laptop**: just use the site in the browser, or in Chrome/Edge choose *Install app*.

## Run locally

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py                                          # API on http://127.0.0.1:5000

cd frontend && npm install && npm run dev              # app on http://localhost:5173 (proxies /api)
```
To test the production build locally: `cd frontend && npm run build`, then open http://127.0.0.1:5000.

## Notes

- Data model: the server stores one JSON document per user with a version number (optimistic locking), which keeps
  every feature identical to the original app. Currency, budget, name and all records sync; see `frontend/src/utils/api.ts`.
- API: `/api/me`, `/api/register`, `/api/login`, `/api/logout`, `/api/change-password`, `/api/state` (see `app.py`).
- Forgot your password? Open a Bash console in the project and run
  `sqlite3 instance/expense_tracker.db "DELETE FROM users;"`, then register again and restore your data from a
  JSON export (or `DELETE FROM users WHERE username='name'` to remove just one account).
- License: Apache-2.0 (see `LICENSE` and `NOTICE`).
