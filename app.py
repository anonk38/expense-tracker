"""Expense Tracker web backend (Flask + SQLite), hardened (see SECURITY.md).

Serves the built React app from ./static_dist and a small JSON API:

    GET  /api/me                 -> who am I / may I register
    POST /api/register           -> create account (first user, or when ALLOW_REGISTRATION=1)
    POST /api/login              -> sign in
    POST /api/logout             -> sign out
    POST /api/change-password
    POST /api/forgot/reset       -> new password with a one-time recovery code (no email needed)
    POST /api/forgot/email       -> e-mail a 6-digit reset code (only if the account has a verified e-mail)
    POST /api/forgot/email-reset -> new password with that e-mailed code
    GET  /api/email/status       -> the account's verified e-mail
    POST /api/email/request      -> send a 6-digit code to a new e-mail address (asks for the current password)
    POST /api/email/verify       -> confirm the code, the address becomes the recovery / login e-mail
    POST /api/email/remove       -> remove the e-mail (asks for the current password)
    GET  /api/recovery/status    -> how many unused recovery codes are left
    POST /api/recovery/generate  -> make a fresh set of recovery codes (asks for the current password)
    GET  /api/state[?since=N]    -> the user's whole ledger as one JSON document
    PUT  /api/state              -> save it (optimistic concurrency via baseVersion)

  Admin only (Version 12; metadata only, never ledgers or balances):
    GET    /api/admin/overview                 -> counts, platform split, user list
    POST   /api/admin/users/<id>/toggle-suspend
    POST   /api/admin/users/<id>/reset-password
    DELETE /api/admin/users/<id>               -> deletes the user and the whole ledger (needs the username typed back)
    POST   /api/admin/settings                 -> {"allowRegistration": true|false}
    GET    /api/admin/backup-db                -> consistent snapshot of the SQLite file
    POST   /api/admin/test-email               -> sends a test mail and explains any failure (admin only)

Environment variables (all optional):
    SECRET_KEY          session signing key (otherwise generated once into instance/secret_key)
    DATABASE_PATH       path of the SQLite file (default: instance/expense_tracker.db)
    ALLOW_REGISTRATION  "1" lets anyone create an account (default: only the very first one)
    CSP_DISABLE         "1" switches the Content-Security-Policy header off (emergency switch only)
    SITE_URL            full address used in link previews, e.g. https://you.pythonanywhere.com (default: detected)

  E-mail for "Forgot password" (optional; pick ONE way to send, see README):
    MAIL_USER, MAIL_PASSWORD   Gmail address + 16-character Google "App password" (works on free PythonAnywhere)
    BREVO_API_KEY, MAIL_FROM   Brevo API key + a sender address verified in Brevo (HTTPS API, free 300 mails/day)
    MAIL_FROM_NAME             display name in the mail (default: Expense Tracker)
    MAIL_REPLY_TO              optional address people can reply to
    MAIL_HOST, MAIL_PORT       other SMTP server (default smtp.gmail.com:587; paid PythonAnywhere accounts only)
"""
import hashlib
import hmac
import html
import json
import os
import re
import secrets
import smtplib
import sqlite3
import ssl
import tempfile
import threading
import time
import urllib.error
import urllib.request
from collections import deque
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from functools import wraps
from urllib.parse import urlparse

from flask import Flask, Response, g, jsonify, request, send_from_directory, session
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

APP_VERSION = "14.0.0"  # Version 14 (keep in sync with frontend/src/version.ts and CHANGELOG.md)
BASE_DIR = os.path.abspath(os.path.dirname(__file__))
INSTANCE_DIR = os.path.join(BASE_DIR, "instance")
STATIC_DIR = os.path.join(BASE_DIR, "static_dist")
os.makedirs(INSTANCE_DIR, exist_ok=True)

DATABASE_PATH = os.environ.get("DATABASE_PATH") or os.path.join(INSTANCE_DIR, "expense_tracker.db")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")
MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128
RECOVERY_CODE_COUNT = 8
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]{1,64}@[A-Za-z0-9.\-]{1,190}\.[A-Za-z]{2,24}$")
EMAIL_CODE_TTL = 15 * 60  # an e-mailed code works for 15 minutes
EMAIL_CODE_MAX_ATTEMPTS = 5  # then the code is destroyed
EMAIL_RESEND_SECONDS = 60
RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I, easy to read and type
MAX_STATE_BYTES = 8 * 1024 * 1024
MAX_STATE_ITEMS = 50000
IS_DEV = os.environ.get("FLASK_DEBUG") == "1"  # only ever set by `python app.py` on your own computer
COMMON_PASSWORDS = {
    "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwertyuiop", "qwerty123",
    "iloveyou", "11111111", "00000000", "abc12345", "admin123", "welcome1", "letmein123", "bangladesh", "dhaka1234",
}
MAX_LOGIN_FAILURES = 8
LOGIN_WINDOW_SECONDS = 10 * 60
PASSWORD_METHOD = "pbkdf2:sha256"


def _load_secret_key() -> str:
    env_key = os.environ.get("SECRET_KEY")
    if env_key:
        return env_key
    path = os.path.join(INSTANCE_DIR, "secret_key")
    if not os.path.exists(path):
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(secrets.token_hex(32))
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
    with open(path, encoding="utf-8") as fh:
        return fh.read().strip()


if __name__ == "__main__":  # local development: allow cookies over plain http
    os.environ.setdefault("FLASK_DEBUG", "1")

app = Flask(__name__, static_folder=None)
app.config.update(
    SECRET_KEY=_load_secret_key(),
    MAX_CONTENT_LENGTH=10 * 1024 * 1024,  # 10 MB per request
    PERMANENT_SESSION_LIFETIME=timedelta(days=365),  # stay signed in on your phone
    SESSION_COOKIE_NAME="et_session" if IS_DEV else "__Host-et_session",  # __Host- = HTTPS only, this site only
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=not IS_DEV,  # HTTPS only (PythonAnywhere is HTTPS)
)
if not IS_DEV:
    app.config["DEBUG"] = False  # never show debug pages in production


# --------------------------------------------------------------------------- database
def get_db() -> sqlite3.Connection:
    if "db" not in g:
        g.db = sqlite3.connect(DATABASE_PATH, timeout=15)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    session_version INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS app_state (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data       TEXT NOT NULL,
    version    INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS recovery_codes (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    used_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_recovery_lookup ON recovery_codes(user_id, code_hash);
CREATE TABLE IF NOT EXISTS email_codes (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose    TEXT NOT NULL,              -- 'reset' (forgot password) or 'verify' (adding an e-mail)
    email      TEXT NOT NULL,
    code_hash  TEXT NOT NULL,
    expires_at REAL NOT NULL,
    attempts   INTEGER NOT NULL DEFAULT 0,
    created_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_email_codes ON email_codes(user_id, purpose);
CREATE TABLE IF NOT EXISTS app_settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_failures (
    username TEXT NOT NULL,
    ts       REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_failures ON login_failures(username, ts);
"""


def init_db() -> None:
    conn = sqlite3.connect(DATABASE_PATH, timeout=15)
    try:
        conn.executescript(SCHEMA)
        # upgrade older databases (Version 7 and before had no session_version column)
        columns = [r[1] for r in conn.execute("PRAGMA table_info(users)")]
        if "session_version" not in columns:
            conn.execute("ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0")
        if "email" not in columns:  # Version 11: verified e-mail address (NULL = none)
            conn.execute("ALTER TABLE users ADD COLUMN email TEXT")
        conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email COLLATE NOCASE) WHERE email IS NOT NULL")
        # Version 12: admin / tracking columns. Each ALTER is safe to repeat and never touches existing data.
        for column, ddl in (
            ("is_admin", "INTEGER NOT NULL DEFAULT 0"),
            ("is_suspended", "INTEGER NOT NULL DEFAULT 0"),
            ("created_at", "TEXT"),
            ("last_active_at", "TEXT"),
            ("last_login_ip", "TEXT"),
            ("last_device", "TEXT"),
        ):
            if column not in columns:
                try:
                    conn.execute(f"ALTER TABLE users ADD COLUMN {column} {ddl}")
                except sqlite3.OperationalError:
                    pass  # already there (another worker was faster)
        conn.execute("UPDATE users SET created_at = datetime('now') WHERE created_at IS NULL")
        # the first registered user is the owner: make them admin if nobody is yet
        if conn.execute("SELECT 1 FROM users WHERE is_admin = 1 LIMIT 1").fetchone() is None:
            conn.execute("UPDATE users SET is_admin = 1 WHERE id = (SELECT MIN(id) FROM users)")
        conn.commit()
    finally:
        conn.close()
    # only the owner of the account may read the database and the secret key
    for path, mode in ((INSTANCE_DIR, 0o700), (DATABASE_PATH, 0o600)):
        try:
            os.chmod(path, mode)
        except OSError:
            pass


init_db()


# --------------------------------------------------------------------------- helpers
def get_setting(db, key: str, default=None):
    row = db.execute("SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def set_setting(db, key: str, value: str) -> None:
    db.execute(
        "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (key, value),
    )


def registration_open(db) -> bool:
    """Open for the very first account; afterwards the admin switch wins, then ALLOW_REGISTRATION=1 from the WSGI file."""
    if db.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
        return True
    chosen = get_setting(db, "allow_registration")
    if chosen is not None:
        return chosen == "1"
    return os.environ.get("ALLOW_REGISTRATION") == "1"


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_device(user_agent: str, client_hint: str = "") -> str:
    """Readable platform label from the User-Agent (and the app's own X-App-Client hint)."""
    ua = (user_agent or "").lower()
    if client_hint == "windows-app" or "pake" in ua or "expensetrackerapp" in ua:
        return "Windows App"
    if "android" in ua:
        return "Android App"  # the APK is a WebView; a phone browser is also counted here
    if "iphone" in ua or "ipad" in ua or "ipod" in ua:
        return "iPhone / iOS"
    if "windows" in ua and ("webview2" in ua or "tauri" in ua):
        return "Windows App"
    if any(k in ua for k in ("windows", "macintosh", "mac os x", "linux", "x11", "cros")):
        return "Desktop Browser"
    return "Other"


def platform_of(device) -> str:
    return {"Android App": "android", "Windows App": "windows", "iPhone / iOS": "ios",
            "Desktop Browser": "web"}.get(device or "", "other")


_last_touch: dict = {}


def touch_user(db, user_id: int, force: bool = False) -> None:
    """Remembers when / from where / on what the account was last used. Throttled to one write a minute."""
    now = time.time()
    if not force and now - _last_touch.get(user_id, 0) < 60:
        return
    if len(_last_touch) > 5000:
        _last_touch.clear()
    _last_touch[user_id] = now
    device = parse_device(request.headers.get("User-Agent", ""), request.headers.get("X-App-Client", ""))
    try:
        db.execute(
            "UPDATE users SET last_active_at = ?, last_login_ip = ?, last_device = ? WHERE id = ?",
            (utc_now(), client_ip()[:64], device, user_id),
        )
        db.commit()
    except sqlite3.OperationalError:  # database busy: tracking is best effort, never block the user
        db.rollback()


def error(message: str, status: int, **extra):
    return jsonify({"error": message, **extra}), status


def client_ip() -> str:
    """The proxy appends the real client address as the LAST X-Forwarded-For entry (earlier ones can be faked)."""
    forwarded = request.headers.get("X-Forwarded-For", "")
    if forwarded:
        return forwarded.split(",")[-1].strip()[:64]
    return request.remote_addr or "unknown"


_hits: dict = {}
_hits_lock = threading.Lock()


def rate_limited(key: str, limit: int, window: int) -> bool:
    """Sliding-window limiter kept in memory (best effort, per server process)."""
    now = time.time()
    with _hits_lock:
        if len(_hits) > 20000:  # keep memory bounded
            for k in [k for k, dq in _hits.items() if not dq or dq[-1] < now - 3600]:
                _hits.pop(k, None)
        dq = _hits.setdefault(key, deque())
        while dq and dq[0] < now - window:
            dq.popleft()
        if len(dq) >= limit:
            return True
        dq.append(now)
        return False


@app.before_request
def api_guards():
    """Checks that run before every API call: rate limit, same-origin, CSRF header."""
    if not request.path.startswith("/api/"):
        return None
    if rate_limited(f"ip:{client_ip()}", 600, 300):
        return error("Too many requests. Slow down.", 429)
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        origin = request.headers.get("Origin")
        if origin and urlparse(origin).netloc != request.host:
            return error("Bad origin", 403)
        if request.headers.get("X-Requested-With") != "ExpenseTracker":
            return error("Bad request", 400)
    return None


CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://ipwho.is; worker-src 'self' blob:; "
    "manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
)


@app.after_request
def security_headers(resp):
    h = resp.headers
    h.setdefault("X-Content-Type-Options", "nosniff")
    h.setdefault("X-Frame-Options", "DENY")
    h.setdefault("Referrer-Policy", "same-origin")
    h.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()")
    h.setdefault("Cross-Origin-Opener-Policy", "same-origin")
    h.setdefault("Cross-Origin-Resource-Policy", "same-origin")
    if not IS_DEV:
        h.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if os.environ.get("CSP_DISABLE") != "1":
        h.setdefault("Content-Security-Policy", CSP)
    if request.path.startswith("/api/"):
        h["Cache-Control"] = "no-store"
    return resp


SUSPENDED_MESSAGE = "This account has been suspended. Please contact the administrator."


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        uid = session.get("uid")
        if not uid:
            return error("Not signed in", 401)
        row = get_db().execute(
            "SELECT id, username, session_version, is_admin, is_suspended FROM users WHERE id = ?", (uid,)
        ).fetchone()
        if row is None or session.get("sv") != row["session_version"]:
            session.clear()  # unknown user, or the password was changed on another device
            return error("Not signed in", 401)
        if row["is_suspended"]:  # /api/me explains it to the person and ends the session
            return error(SUSPENDED_MESSAGE, 401, suspended=True)
        g.user = row
        return view(*args, **kwargs)

    return wrapped


def _json_body() -> dict:
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def _too_many_failures(db, username: str) -> bool:
    cutoff = time.time() - LOGIN_WINDOW_SECONDS
    db.execute("DELETE FROM login_failures WHERE ts < ?", (cutoff,))
    n = db.execute(
        "SELECT COUNT(*) FROM login_failures WHERE username = ? AND ts >= ?", (username.lower(), cutoff)
    ).fetchone()[0]
    return n >= MAX_LOGIN_FAILURES


def _start_session(user_id: int, session_version: int = 0) -> None:
    session.clear()
    session["uid"] = user_id
    session["sv"] = session_version
    session.permanent = True


DUMMY_HASH = generate_password_hash("not-a-real-password", method=PASSWORD_METHOD)  # for constant-time logins


def _password_problem(password: str, username: str = ""):
    if len(password) < MIN_PASSWORD_LENGTH:
        return f"Password must be at least {MIN_PASSWORD_LENGTH} characters"
    if len(password) > MAX_PASSWORD_LENGTH:
        return f"Password must be at most {MAX_PASSWORD_LENGTH} characters"
    if password.lower() in COMMON_PASSWORDS or (username and password.lower() == username.lower()):
        return "That password is too easy to guess. Choose another one."
    return None


# --------------------------------------------------------------------------- recovery codes
def _code_hash(code: str) -> str:
    """Codes are stored as HMAC-SHA256 keyed with the server secret, so a leaked database alone reveals nothing."""
    key = app.config["SECRET_KEY"].encode("utf-8")
    return hmac.new(key, code.encode("utf-8"), hashlib.sha256).hexdigest()


def _normalize_code(raw) -> str:
    return re.sub(r"[^A-Z0-9]", "", str(raw).upper())[:20]


def _new_recovery_codes(db, user_id: int) -> list:
    """Replaces every old code of the user with a fresh set. The plain codes are returned ONCE and never stored."""
    codes = ["".join(secrets.choice(RECOVERY_ALPHABET) for _ in range(10)) for _ in range(RECOVERY_CODE_COUNT)]
    db.execute("DELETE FROM recovery_codes WHERE user_id = ?", (user_id,))
    db.executemany(
        "INSERT INTO recovery_codes (user_id, code_hash) VALUES (?, ?)",
        [(user_id, _code_hash(c)) for c in codes],
    )
    return [f"{c[:5]}-{c[5:]}" for c in codes]


# --------------------------------------------------------------------------- auth API
@app.get("/api/me")
def me():
    db = get_db()
    has_users = db.execute("SELECT COUNT(*) FROM users").fetchone()[0] > 0
    payload = {"authenticated": False, "canRegister": registration_open(db), "hasUsers": has_users,
               "emailConfigured": mail_configured(), "isAdmin": False, "is_admin": False}
    uid = session.get("uid")
    if uid:
        row = db.execute(
            "SELECT username, email, session_version, is_admin, is_suspended FROM users WHERE id = ?", (uid,)
        ).fetchone()
        if row and session.get("sv") == row["session_version"]:
            if row["is_suspended"]:
                session.clear()
                payload.update(suspended=True, error=SUSPENDED_MESSAGE)
            else:
                is_admin = bool(row["is_admin"])
                payload.update(authenticated=True, username=row["username"], email=row["email"],
                               isAdmin=is_admin, is_admin=is_admin)
                touch_user(db, uid)
    return jsonify(payload)


@app.post("/api/register")
def register():
    db = get_db()
    if not registration_open(db):
        return error("Registration is closed", 403)
    body = _json_body()
    username = str(body.get("username", "")).strip()
    password = str(body.get("password", ""))
    email = str(body.get("email", "")).strip()
    if not USERNAME_RE.match(username):
        return error("Username: 3-32 characters (letters, numbers, . _ -)", 400)
    if email and not EMAIL_RE.match(email):
        return error("That e-mail address does not look right", 400)
    problem = _password_problem(password, username)
    if problem:
        return error(problem, 400)
    if rate_limited(f"reg:{client_ip()}", 5, 3600):
        return error("Too many sign-up attempts. Try again later.", 429)
    try:
        cur = db.execute(
            "INSERT INTO users (username, password_hash) VALUES (?, ?)",
            (username, generate_password_hash(password, method=PASSWORD_METHOD)),
        )
        db.commit()
    except sqlite3.IntegrityError:
        return error("That username is already taken", 409)
    codes = _new_recovery_codes(db, cur.lastrowid)
    if db.execute("SELECT 1 FROM users WHERE is_admin = 1 LIMIT 1").fetchone() is None:
        db.execute("UPDATE users SET is_admin = 1 WHERE id = ?", (cur.lastrowid,))  # the owner
    db.commit()
    _start_session(cur.lastrowid, 0)
    touch_user(db, cur.lastrowid, force=True)
    email_pending = None
    if email and mail_configured() and _email_available(db, email, cur.lastrowid):
        try:
            _send_code_mail(email, _issue_email_code(db, cur.lastrowid, "verify", email), "verify")
            db.commit()
            email_pending = email
        except MailError:
            db.rollback()
    return jsonify({"username": username, "recoveryCodes": codes, "emailPending": email_pending}), 201


@app.post("/api/login")
def login():
    db = get_db()
    body = _json_body()
    username = str(body.get("username", "")).strip()  # may also be a verified e-mail address
    password = str(body.get("password", ""))
    if len(username) > 254 or len(password) > MAX_PASSWORD_LENGTH:
        return error("Wrong username or password", 401)
    if rate_limited(f"login:{client_ip()}", 30, 600) or _too_many_failures(db, username):
        db.commit()
        return error("Too many failed attempts. Try again in a few minutes.", 429)
    row = _find_user(db, username, "id, username, password_hash, session_version, is_suspended")
    # always verify a hash, so an unknown username takes as long as a wrong password
    valid = check_password_hash(row["password_hash"] if row else DUMMY_HASH, password) and row is not None
    if not valid:
        db.execute("INSERT INTO login_failures (username, ts) VALUES (?, ?)", (username.lower(), time.time()))
        db.commit()
        app.logger.warning("failed login for %r from %s", username[:32], client_ip())
        return error("Wrong username or password", 401)
    db.execute("DELETE FROM login_failures WHERE username = ?", (username.lower(),))
    db.commit()
    if row["is_suspended"]:  # said only after the password was right, so it does not reveal accounts
        return error(SUSPENDED_MESSAGE, 403, suspended=True)
    _start_session(row["id"], row["session_version"])
    touch_user(db, row["id"], force=True)
    return jsonify({"username": row["username"]})


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})


@app.post("/api/change-password")
@login_required
def change_password():
    body = _json_body()
    current = str(body.get("currentPassword", ""))
    new = str(body.get("newPassword", ""))
    db = get_db()
    if rate_limited(f"pw:{g.user['id']}", 10, 3600):
        return error("Too many attempts. Try again later.", 429)
    row = db.execute("SELECT password_hash FROM users WHERE id = ?", (g.user["id"],)).fetchone()
    if not check_password_hash(row["password_hash"], current):
        return error("Current password is wrong", 403)
    problem = _password_problem(new, g.user["username"])
    if problem:
        return error(problem, 400)
    new_version = g.user["session_version"] + 1
    db.execute(
        "UPDATE users SET password_hash = ?, session_version = ? WHERE id = ?",
        (generate_password_hash(new, method=PASSWORD_METHOD), new_version, g.user["id"]),
    )
    db.commit()
    session["sv"] = new_version  # this device stays signed in, every other device is signed out
    return jsonify({"ok": True})


@app.post("/api/forgot/reset")
def forgot_reset():
    """Forgot password: username + one recovery code + new password. Data is never touched, only the password changes."""
    db = get_db()
    body = _json_body()
    username = str(body.get("username", "")).strip()
    code = _normalize_code(body.get("recoveryCode", ""))
    new_password = str(body.get("newPassword", ""))
    generic = "Invalid username or recovery code"
    if len(username) > 64 or len(new_password) > MAX_PASSWORD_LENGTH:
        return error(generic, 400)
    lock_key = "reset:" + username
    if rate_limited(f"reset:{client_ip()}", 10, 3600) or _too_many_failures(db, lock_key):
        db.commit()
        return error("Too many attempts. Try again in a few minutes.", 429)
    user = db.execute("SELECT id, username FROM users WHERE username = ?", (username,)).fetchone()
    code_row = None
    if user is not None and len(code) == 10:
        code_row = db.execute(
            "SELECT id FROM recovery_codes WHERE user_id = ? AND code_hash = ? AND used_at IS NULL",
            (user["id"], _code_hash(code)),
        ).fetchone()
    if user is None or code_row is None:
        db.execute("INSERT INTO login_failures (username, ts) VALUES (?, ?)", (lock_key.lower(), time.time()))
        db.commit()
        app.logger.warning("failed password reset for %r from %s", username[:32], client_ip())
        return error(generic, 400)
    problem = _password_problem(new_password, user["username"])
    if problem:
        return error(problem, 400)
    db.execute(
        "UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?",
        (generate_password_hash(new_password, method=PASSWORD_METHOD), user["id"]),
    )
    db.execute("UPDATE recovery_codes SET used_at = datetime('now') WHERE id = ?", (code_row["id"],))
    db.execute("DELETE FROM login_failures WHERE username IN (?, ?)", (username.lower(), lock_key.lower()))
    remaining = db.execute(
        "SELECT COUNT(*) FROM recovery_codes WHERE user_id = ? AND used_at IS NULL", (user["id"],)
    ).fetchone()[0]
    db.commit()
    app.logger.warning("password reset with a recovery code for %r from %s", username[:32], client_ip())
    return jsonify({"ok": True, "remainingCodes": remaining})


@app.get("/api/recovery/status")
@login_required
def recovery_status():
    remaining = get_db().execute(
        "SELECT COUNT(*) FROM recovery_codes WHERE user_id = ? AND used_at IS NULL", (g.user["id"],)
    ).fetchone()[0]
    return jsonify({"remaining": remaining})


@app.post("/api/recovery/generate")
@login_required
def recovery_generate():
    db = get_db()
    if rate_limited(f"recgen:{g.user['id']}", 5, 3600):
        return error("Too many attempts. Try again later.", 429)
    current = str(_json_body().get("currentPassword", ""))
    row = db.execute("SELECT password_hash FROM users WHERE id = ?", (g.user["id"],)).fetchone()
    if not check_password_hash(row["password_hash"], current):
        return error("Current password is wrong", 403)
    codes = _new_recovery_codes(db, g.user["id"])
    db.commit()
    return jsonify({"recoveryCodes": codes})


# --------------------------------------------------------------------------- e-mail (forgot password by e-mail)
class MailError(Exception):
    """Mail could not be sent. `hint` is a short, secret-free explanation shown only to the admin test button."""

    def __init__(self, message: str, hint: str = ""):
        super().__init__(message)
        self.hint = hint


def _mail_sender() -> str:
    return os.environ.get("MAIL_FROM") or os.environ.get("MAIL_USER") or ""


def mail_provider() -> str:
    if os.environ.get("BREVO_API_KEY") and _mail_sender():
        return "brevo"
    if os.environ.get("MAIL_USER") and os.environ.get("MAIL_PASSWORD"):
        return "smtp"
    return "none"


def _mail_failure_hint(exc: Exception) -> str:
    """Explains a mail failure to the admin without ever including keys or passwords."""
    if isinstance(exc, urllib.error.HTTPError):
        detail = ""
        try:
            detail = str(json.loads(exc.read(2000).decode("utf-8", "replace")).get("message", ""))[:160]
        except Exception:
            pass
        if exc.code in (401, 403):
            return f"Brevo refused the request ({exc.code}). Check BREVO_API_KEY, and that the sender address is verified in Brevo. {detail}".strip()
        return f"Brevo answered {exc.code}. {detail}".strip()
    if isinstance(exc, smtplib.SMTPAuthenticationError):
        return "The mail server rejected the login. Check MAIL_USER and the App Password in the WSGI file."
    if isinstance(exc, (OSError, smtplib.SMTPException)):
        return "Could not reach the mail server (a free PythonAnywhere account can only use Gmail SMTP or the allowed API services)."
    return "Unexpected mail error. See the server error log."


def mail_configured() -> bool:
    if os.environ.get("BREVO_API_KEY") and _mail_sender():
        return True
    return bool(os.environ.get("MAIL_USER") and os.environ.get("MAIL_PASSWORD"))


def _build_code_html(title_text: str, code: str, footer_text: str) -> str:
    safe_code = html.escape(code)
    safe_title = html.escape(title_text)
    safe_footer = html.escape(footer_text)
    return f"""
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 28px 20px; background-color: #ffffff; color: #111827;">
  <div style="border: 1px solid #e5e7eb; border-radius: 14px; padding: 32px 24px; text-align: center;">
    <div style="font-size: 13px; font-weight: 600; letter-spacing: 0.6px; text-transform: uppercase; color: #6b7280; margin-bottom: 12px;">
      Expense Tracker
    </div>
    <p style="font-size: 16px; color: #1f2937; margin: 0 0 20px 0;">
      {safe_title}
    </p>
    <div style="display: inline-block; background-color: #f3f4f6; border: 1px dashed #9ca3af; border-radius: 10px; padding: 14px 28px; margin-bottom: 10px;">
      <span style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #111827; user-select: all; -webkit-user-select: all; -moz-user-select: all; cursor: pointer;">{safe_code}</span>
    </div>
    <div style="font-size: 12px; color: #6b7280; margin-bottom: 24px;">
      Tap or click the code above to select &amp; copy
    </div>
    <p style="font-size: 13px; line-height: 1.6; color: #4b5563; margin: 0;">
      {safe_footer}
    </p>
  </div>
</div>
"""


def send_email(to: str, subject: str, text: str, html_body: str = "") -> None:
    """Sends one mail (plain text + optional HTML) through Brevo (HTTPS API) or SMTP (Gmail by default). Raises MailError."""
    if not mail_configured() or not EMAIL_RE.match(to):
        raise MailError("mail is not configured", "E-mail is not set up. Add BREVO_API_KEY and MAIL_FROM (or MAIL_USER and MAIL_PASSWORD).")
    name = os.environ.get("MAIL_FROM_NAME", "Expense Tracker")
    sender = _mail_sender()
    reply_to = os.environ.get("MAIL_REPLY_TO", "").strip()
    try:
        if os.environ.get("BREVO_API_KEY"):
            data = {
                "sender": {"name": name, "email": sender},
                "to": [{"email": to}],
                "subject": subject,
                "textContent": text,
            }
            if html_body:
                data["htmlContent"] = html_body
            if EMAIL_RE.match(reply_to):
                data["replyTo"] = {"email": reply_to}
            payload = json.dumps(data).encode("utf-8")
            req = urllib.request.Request(
                "https://api.brevo.com/v3/smtp/email", data=payload, method="POST",
                headers={"api-key": os.environ["BREVO_API_KEY"], "content-type": "application/json",
                         "accept": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=15):
                return
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = formataddr((name, sender))
        msg["To"] = to
        msg["Date"] = formatdate(localtime=False)
        msg["Message-ID"] = make_msgid(domain=sender.split("@")[-1] or None)
        msg["Auto-Submitted"] = "auto-generated"  # tells other mail systems this is a system message
        if EMAIL_RE.match(reply_to):
            msg["Reply-To"] = reply_to
        msg.set_content(text)
        if html_body:
            msg.add_alternative(html_body, subtype="html")
        host = os.environ.get("MAIL_HOST", "smtp.gmail.com")
        port = int(os.environ.get("MAIL_PORT", "587"))
        with smtplib.SMTP(host, port, timeout=15) as smtp:
            smtp.starttls(context=ssl.create_default_context())
            smtp.login(os.environ["MAIL_USER"], os.environ["MAIL_PASSWORD"])
            smtp.send_message(msg)
    except Exception as exc:  # never include the message body (it holds a code) in the log
        app.logger.error("sending mail failed: %s: %s", type(exc).__name__, str(exc)[:200])
        raise MailError("could not send the mail", _mail_failure_hint(exc)) from exc


def _send_in_background(to: str, subject: str, text: str, html_body: str = "") -> None:
    """Fire-and-forget, so an unknown account and a known one answer equally fast."""
    def work():
        try:
            send_email(to, subject, text, html_body)
        except MailError:
            pass  # already logged

    threading.Thread(target=work, daemon=True).start()


MAIL_TEXTS = {
    "reset": (
        "Your Password Reset Code",
        "Your password reset code is:",
        "It works for 15 minutes and only once. If you didn't ask for it, ignore this mail — your password stays the same.",
    ),
    "verify": (
        "Confirm Your E-mail Address",
        "Your confirmation code is:",
        "Type it in the app to confirm this e-mail address. It works for 15 minutes. If you didn't ask for it, ignore this mail.",
    ),
}


def _mail_text(kind: str, code: str):
    subject, title_text, footer_text = MAIL_TEXTS[kind]
    text_body = f"{title_text} {code}\n\n{footer_text}\n"
    html_body = _build_code_html(title_text, code, footer_text)
    return subject, text_body, html_body


def _send_code_mail(to: str, code: str, kind: str, background: bool = False) -> None:
    subject, text_body, html_body = _mail_text(kind, code)
    if background:
        _send_in_background(to, subject, text_body, html_body)
    else:
        send_email(to, subject, text_body, html_body)


def _find_user(db, identifier: str, columns: str):
    """Finds an account by username, or by verified e-mail address when the text contains an @."""
    if "@" in identifier:
        return db.execute(f"SELECT {columns} FROM users WHERE email = ? COLLATE NOCASE", (identifier,)).fetchone()
    return db.execute(f"SELECT {columns} FROM users WHERE username = ?", (identifier,)).fetchone()


def _email_available(db, email: str, user_id: int) -> bool:
    row = db.execute("SELECT id FROM users WHERE email = ? COLLATE NOCASE", (email,)).fetchone()
    return row is None or row["id"] == user_id


def _email_code_hash(user_id: int, purpose: str, code: str) -> str:
    return _code_hash(f"email:{purpose}:{user_id}:{code}")


def _issue_email_code(db, user_id: int, purpose: str, email: str) -> str:
    """Creates a fresh 6-digit code (older ones of the same kind stop working). Only its hash is stored."""
    code = f"{secrets.randbelow(10 ** 6):06d}"
    now = time.time()
    db.execute("DELETE FROM email_codes WHERE user_id = ? AND purpose = ?", (user_id, purpose))
    db.execute(
        "INSERT INTO email_codes (user_id, purpose, email, code_hash, expires_at, attempts, created_at) "
        "VALUES (?, ?, ?, ?, ?, 0, ?)",
        (user_id, purpose, email, _email_code_hash(user_id, purpose, code), now + EMAIL_CODE_TTL, now),
    )
    return code


def _recently_sent(db, user_id: int, purpose: str) -> bool:
    row = db.execute(
        "SELECT created_at FROM email_codes WHERE user_id = ? AND purpose = ?", (user_id, purpose)
    ).fetchone()
    return row is not None and row["created_at"] > time.time() - EMAIL_RESEND_SECONDS


def _check_email_code(db, user_id: int, purpose: str, raw_code):
    """Returns the code row when the code is right; wrong guesses are counted and kill the code after 5."""
    code = re.sub(r"\D", "", str(raw_code))[:6]
    row = db.execute("SELECT * FROM email_codes WHERE user_id = ? AND purpose = ?", (user_id, purpose)).fetchone()
    if row is None:
        return None
    if row["expires_at"] < time.time() or row["attempts"] >= EMAIL_CODE_MAX_ATTEMPTS:
        db.execute("DELETE FROM email_codes WHERE id = ?", (row["id"],))
        db.commit()
        return None
    if len(code) == 6 and hmac.compare_digest(row["code_hash"], _email_code_hash(user_id, purpose, code)):
        return row
    if row["attempts"] + 1 >= EMAIL_CODE_MAX_ATTEMPTS:
        db.execute("DELETE FROM email_codes WHERE id = ?", (row["id"],))
    else:
        db.execute("UPDATE email_codes SET attempts = attempts + 1 WHERE id = ?", (row["id"],))
    db.commit()
    return None


@app.post("/api/forgot/email")
def forgot_email():
    """Step 1: send a 6-digit code to the verified e-mail of the account. The answer is always the same."""
    if not mail_configured():
        return error("E-mail is not set up on this site. Use a recovery code instead.", 503)
    db = get_db()
    identifier = str(_json_body().get("identifier", "")).strip()
    answer = jsonify({"ok": True, "message": "If this account has a verified e-mail, a code was sent. Check your inbox and spam."})
    if not identifier or len(identifier) > 254:
        return answer
    if rate_limited(f"fgm:{client_ip()}", 6, 3600) or rate_limited(f"fgmu:{identifier.lower()}", 4, 3600):
        return error("Too many attempts. Try again later.", 429)
    user = _find_user(db, identifier, "id, email")
    if user is not None and user["email"] and not _recently_sent(db, user["id"], "reset"):
        code = _issue_email_code(db, user["id"], "reset", user["email"])
        db.commit()
        _send_code_mail(user["email"], code, "reset", background=True)
    return answer


@app.post("/api/forgot/email-reset")
def forgot_email_reset():
    """Step 2: e-mailed code + new password. The ledger is never touched."""
    db = get_db()
    body = _json_body()
    identifier = str(body.get("identifier", "")).strip()
    new_password = str(body.get("newPassword", ""))
    generic = "Wrong or expired code"
    if not identifier or len(identifier) > 254 or len(new_password) > MAX_PASSWORD_LENGTH:
        return error(generic, 400)
    lock_key = "emreset:" + identifier
    if rate_limited(f"emreset:{client_ip()}", 12, 3600) or _too_many_failures(db, lock_key):
        db.commit()
        return error("Too many attempts. Try again in a few minutes.", 429)
    user = _find_user(db, identifier, "id, username, email")
    row = _check_email_code(db, user["id"], "reset", body.get("code", "")) if user is not None else None
    if user is None or row is None or row["email"].lower() != (user["email"] or "").lower():
        db.execute("INSERT INTO login_failures (username, ts) VALUES (?, ?)", (lock_key.lower(), time.time()))
        db.commit()
        app.logger.warning("failed e-mail password reset for %r from %s", identifier[:32], client_ip())
        return error(generic, 400)
    problem = _password_problem(new_password, user["username"])
    if problem:
        return error(problem, 400)  # the code is kept, the user can pick a better password
    db.execute(
        "UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?",
        (generate_password_hash(new_password, method=PASSWORD_METHOD), user["id"]),
    )
    db.execute("DELETE FROM email_codes WHERE user_id = ? AND purpose = 'reset'", (user["id"],))
    db.execute("DELETE FROM login_failures WHERE username IN (?, ?, ?)",
               (lock_key.lower(), identifier.lower(), user["username"].lower()))
    db.commit()
    app.logger.warning("password reset by e-mail code for %r from %s", user["username"][:32], client_ip())
    _send_in_background(
        user["email"],
        "Your Expense Tracker Password Was Changed",
        "Your password was just changed with an e-mailed code. If this was not you, use "
        "Forgot password again right away, or ask the person who runs the site.\n",
    )
    return jsonify({"ok": True})


@app.get("/api/email/status")
@login_required
def email_status():
    row = get_db().execute("SELECT email FROM users WHERE id = ?", (g.user["id"],)).fetchone()
    return jsonify({"configured": mail_configured(), "email": row["email"]})


@app.post("/api/email/request")
@login_required
def email_request():
    """Settings: add or change the e-mail. A code is sent to the NEW address and must be typed back."""
    if not mail_configured():
        return error("E-mail is not set up on this site yet (see README, 'E-mail for Forgot password').", 503)
    db = get_db()
    body = _json_body()
    email = str(body.get("email", "")).strip()
    if rate_limited(f"emreq:{g.user['id']}", 6, 3600):
        return error("Too many attempts. Try again later.", 429)
    row = db.execute("SELECT password_hash FROM users WHERE id = ?", (g.user["id"],)).fetchone()
    if not check_password_hash(row["password_hash"], str(body.get("currentPassword", ""))):
        return error("Current password is wrong", 403)
    if not EMAIL_RE.match(email):
        return error("That e-mail address does not look right", 400)
    if not _email_available(db, email, g.user["id"]):
        return error("That e-mail is already used by another account", 409)
    if _recently_sent(db, g.user["id"], "verify"):
        return error("A code was just sent. Wait a minute before asking again.", 429)
    code = _issue_email_code(db, g.user["id"], "verify", email)
    try:
        _send_code_mail(email, code, "verify")
    except MailError:
        db.rollback()
        return error("The e-mail could not be sent. Check the mail settings on the server (see README).", 502)
    db.commit()
    return jsonify({"ok": True})


@app.post("/api/email/verify")
@login_required
def email_verify():
    db = get_db()
    if rate_limited(f"emver:{g.user['id']}", 20, 3600):
        return error("Too many attempts. Try again later.", 429)
    row = _check_email_code(db, g.user["id"], "verify", _json_body().get("code", ""))
    if row is None:
        return error("Wrong or expired code", 400)
    if not _email_available(db, row["email"], g.user["id"]):
        return error("That e-mail is already used by another account", 409)
    db.execute("UPDATE users SET email = ? WHERE id = ?", (row["email"], g.user["id"]))
    db.execute("DELETE FROM email_codes WHERE user_id = ? AND purpose = 'verify'", (g.user["id"],))
    db.commit()
    return jsonify({"ok": True, "email": row["email"]})


@app.post("/api/email/remove")
@login_required
def email_remove():
    db = get_db()
    row = db.execute("SELECT password_hash FROM users WHERE id = ?", (g.user["id"],)).fetchone()
    if not check_password_hash(row["password_hash"], str(_json_body().get("currentPassword", ""))):
        return error("Current password is wrong", 403)
    db.execute("UPDATE users SET email = NULL WHERE id = ?", (g.user["id"],))
    db.execute("DELETE FROM email_codes WHERE user_id = ?", (g.user["id"],))
    db.commit()
    return jsonify({"ok": True})


# --------------------------------------------------------------------------- ledger API
LIST_KEYS = ("accounts", "expenses", "plannedTransactions", "debtsDues", "customCategories")


def _valid_state(data) -> bool:
    if not isinstance(data, dict):
        return False
    for key in LIST_KEYS:
        items = data.get(key, [])
        if not isinstance(items, list) or len(items) > MAX_STATE_ITEMS:
            return False
        if not all(isinstance(item, dict) for item in items):
            return False
    return True


@app.get("/api/state")
@login_required
def get_state():
    touch_user(get_db(), g.user["id"])
    row = get_db().execute(
        "SELECT data, version FROM app_state WHERE user_id = ?", (g.user["id"],)
    ).fetchone()
    if row is None:
        return jsonify({"version": 0, "data": None})
    since = request.args.get("since", type=int)
    if since is not None and since == row["version"]:
        return jsonify({"version": row["version"], "unchanged": True, "data": None})
    return jsonify({"version": row["version"], "data": json.loads(row["data"])})


@app.put("/api/state")
@login_required
def put_state():
    body = _json_body()
    data = body.get("data")
    base_version = body.get("baseVersion")
    if not _valid_state(data) or not isinstance(base_version, int):
        return error("Invalid data", 400)
    payload = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
    if len(payload.encode("utf-8")) > MAX_STATE_BYTES:
        return error("Data is too large", 413)
    if rate_limited(f"put:{g.user['id']}", 240, 600):
        return error("Saving too fast. Try again in a moment.", 429)
    db = get_db()
    uid = g.user["id"]

    if base_version == 0:
        try:
            db.execute("INSERT INTO app_state (user_id, data, version) VALUES (?, ?, 1)", (uid, payload))
            db.commit()
            return jsonify({"version": 1})
        except sqlite3.IntegrityError:
            db.rollback()  # a row already exists -> fall through to the conflict answer below
    else:
        cur = db.execute(
            "UPDATE app_state SET data = ?, version = version + 1, updated_at = datetime('now') "
            "WHERE user_id = ? AND version = ?",
            (payload, uid, base_version),
        )
        db.commit()
        if cur.rowcount == 1:
            return jsonify({"version": base_version + 1})

    row = db.execute("SELECT data, version FROM app_state WHERE user_id = ?", (uid,)).fetchone()
    if row is None:
        return error("State not found", 409, version=0, data=None)
    return error("Data was changed on another device", 409, version=row["version"], data=json.loads(row["data"]))


# --------------------------------------------------------------------------- admin (Version 12)
ONLINE_MINUTES = 15


def admin_required(view):
    """Signed in + admin + the CSRF header (also on GET). Non-admins get 404, as if the page did not exist."""
    @wraps(view)
    def wrapped(*args, **kwargs):
        if request.headers.get("X-Requested-With") != "ExpenseTracker":
            return error("Bad request", 400)
        if not g.user["is_admin"]:
            return error("Not found", 404)
        return view(*args, **kwargs)

    return login_required(wrapped)


def _parse_utc(text):
    try:
        return datetime.strptime(text, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None


def _admin_user_row(r, now):
    seen = _parse_utc(r["last_active_at"])
    online = bool(seen and now - seen <= timedelta(minutes=ONLINE_MINUTES))
    return {
        "id": r["id"],
        "username": r["username"],
        "recovery_email": r["email"],
        "is_admin": bool(r["is_admin"]),
        "is_suspended": bool(r["is_suspended"]),
        "created_at": r["created_at"],
        "last_active_at": r["last_active_at"],
        "last_login_ip": r["last_login_ip"],
        "last_device": r["last_device"],
        "platform": platform_of(r["last_device"]) if r["last_device"] else "unknown",
        "online": online,
        "active_today": bool(seen and now - seen <= timedelta(hours=24)),
    }


@app.get("/api/admin/overview")
@admin_required
def admin_overview():
    db = get_db()
    now = datetime.now(timezone.utc)
    rows = db.execute(
        "SELECT id, username, email, is_admin, is_suspended, created_at, last_active_at, last_login_ip, last_device "
        "FROM users ORDER BY COALESCE(last_active_at, created_at) DESC, id DESC"
    ).fetchall()  # metadata only: nothing from app_state is ever read here
    users = [_admin_user_row(r, now) for r in rows]
    platforms = {"android": 0, "windows": 0, "ios": 0, "web": 0, "other": 0, "unknown": 0}
    for u in users:
        platforms[u["platform"]] = platforms.get(u["platform"], 0) + 1
    return jsonify({
        "stats": {
            "total_users": len(users),
            "active_today": sum(1 for u in users if u["active_today"]),
            "online_now": sum(1 for u in users if u["online"]),
            "suspended": sum(1 for u in users if u["is_suspended"]),
            "platforms": platforms,
        },
        "allow_registration": registration_open(db),
        "mail": {"configured": mail_configured(), "provider": mail_provider(), "sender": _mail_sender()},
        "online_window_minutes": ONLINE_MINUTES,
        "server_time": utc_now(),
        "users": users,
    })


def _target_user(user_id: int):
    row = get_db().execute(
        "SELECT id, username, is_admin, is_suspended FROM users WHERE id = ?", (user_id,)
    ).fetchone()
    if row is None:
        return None, error("User not found", 404)
    if row["id"] == g.user["id"]:
        return None, error("You cannot do this to your own admin account.", 400)
    return row, None


@app.post("/api/admin/users/<int:user_id>/toggle-suspend")
@admin_required
def admin_toggle_suspend(user_id: int):
    target, err = _target_user(user_id)
    if err:
        return err
    db = get_db()
    suspend = 0 if target["is_suspended"] else 1
    # no session change needed: every API call of a suspended user is refused with a clear message
    db.execute("UPDATE users SET is_suspended = ? WHERE id = ?", (suspend, user_id))
    db.commit()
    app.logger.warning("admin %r %s user %r", g.user["username"], "suspended" if suspend else "reactivated", target["username"])
    return jsonify({"ok": True, "is_suspended": bool(suspend)})


@app.post("/api/admin/users/<int:user_id>/reset-password")
@admin_required
def admin_reset_password(user_id: int):
    target, err = _target_user(user_id)
    if err:
        return err
    if rate_limited(f"adminreset:{g.user['id']}", 20, 3600):
        return error("Too many resets. Try again later.", 429)
    new_password = str(_json_body().get("newPassword", ""))
    generated = False
    if not new_password:
        generated = True
        for _ in range(20):
            new_password = secrets.token_urlsafe(9)  # 12 characters
            if not _password_problem(new_password, target["username"]):
                break
    problem = _password_problem(new_password, target["username"])
    if problem:
        return error(problem, 400)
    db = get_db()
    db.execute("UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?",
               (generate_password_hash(new_password, method=PASSWORD_METHOD), user_id))
    db.execute("DELETE FROM login_failures WHERE username = ?", (target["username"].lower(),))
    db.commit()
    app.logger.warning("admin %r reset the password of %r", g.user["username"], target["username"])
    result = {"ok": True}
    if generated:
        result["temporary_password"] = new_password  # shown once, never stored in clear text
    return jsonify(result)


@app.delete("/api/admin/users/<int:user_id>")
@admin_required
def admin_delete_user(user_id: int):
    target, err = _target_user(user_id)
    if err:
        return err
    if str(_json_body().get("confirmUsername", "")).strip().lower() != target["username"].lower():
        return error("Type the username to confirm the deletion.", 400)
    db = get_db()
    db.execute("DELETE FROM users WHERE id = ?", (user_id,))  # foreign keys remove ledger, codes, e-mail codes
    db.execute("DELETE FROM login_failures WHERE username = ?", (target["username"].lower(),))
    db.commit()
    app.logger.warning("admin %r deleted user %r", g.user["username"], target["username"])
    return jsonify({"ok": True})


@app.post("/api/admin/test-email")
@admin_required
def admin_test_email():
    """Sends one test mail (in the same design as the real code mails) so the admin can check the Brevo / Gmail setup."""
    if rate_limited(f"testmail:{g.user['id']}", 5, 600):
        return error("Too many tests. Wait a few minutes.", 429)
    provider = mail_provider()
    if provider == "none":
        return jsonify({"ok": False, "provider": provider,
                        "detail": "E-mail is not set up yet. Add BREVO_API_KEY and MAIL_FROM (or MAIL_USER and MAIL_PASSWORD) "
                                  "to the PythonAnywhere WSGI file, then press Reload."})
    to = str(_json_body().get("to", "")).strip()
    if not to:
        row = get_db().execute("SELECT email FROM users WHERE id = ?", (g.user["id"],)).fetchone()
        to = (row["email"] or "") if row else ""
    if not EMAIL_RE.match(to):
        return error("Type the e-mail address to send the test to.", 400)
    text = "This is a test email from your Expense Tracker site.\n\nIf you see it in your inbox (not in Spam), email delivery works.\n"
    try:
        send_email(to, "Expense Tracker Test Email", text,
                   _build_code_html("This is a test email. Your code would appear here:", "123456",
                                    "If you see this in your inbox (not in Spam), email delivery works."))
    except MailError as exc:
        return jsonify({"ok": False, "provider": provider, "detail": exc.hint or "Could not send the mail. See the server error log."})
    return jsonify({"ok": True, "provider": provider, "detail": f"Test mail sent to {to}. Check the inbox and the Spam folder."})


@app.post("/api/admin/settings")
@admin_required
def admin_settings():
    body = _json_body()
    if not isinstance(body.get("allowRegistration"), bool):
        return error("allowRegistration must be true or false", 400)
    db = get_db()
    set_setting(db, "allow_registration", "1" if body["allowRegistration"] else "0")
    db.commit()
    return jsonify({"ok": True, "allow_registration": registration_open(db)})


@app.get("/api/admin/backup-db")
@admin_required
def admin_backup_db():
    """A consistent copy of the whole database (it holds EVERY user's ledger and the password hashes: keep it private)."""
    if rate_limited(f"adminbackup:{g.user['id']}", 6, 3600):
        return error("Too many backups. Try again later.", 429)
    fd, tmp_path = tempfile.mkstemp(dir=INSTANCE_DIR, suffix=".bak")
    os.close(fd)
    try:
        src = sqlite3.connect(DATABASE_PATH, timeout=30)
        dst = sqlite3.connect(tmp_path)
        try:
            src.backup(dst)
        finally:
            dst.close()
            src.close()
        with open(tmp_path, "rb") as fh:
            data = fh.read()
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass
    name = "expense_tracker_backup_" + datetime.now(timezone.utc).strftime("%Y%m%d_%H%M") + ".db"
    app.logger.warning("admin %r downloaded a database backup", g.user["username"])
    return Response(data, mimetype="application/octet-stream",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


@app.get("/api/health")
def health():
    return jsonify({"ok": True, "version": APP_VERSION})


@app.errorhandler(HTTPException)
def http_error(e):
    if request.path.startswith("/api/"):
        return error(e.name, e.code or 500)
    return e


@app.errorhandler(Exception)
def unhandled_error(e):
    app.logger.exception("Unhandled error")  # details go to the server log only, never to the visitor
    if request.path.startswith("/api/"):
        return error("Server error", 500)
    return "Server error", 500


# --------------------------------------------------------------------------- frontend
NOT_BUILT = (
    "<h2>Frontend not built yet</h2>"
    "<p>The API is running, but <code>static_dist/index.html</code> is missing. "
    "Build the React app (<code>cd frontend &amp;&amp; npm install &amp;&amp; npm run build</code>) "
    "or let the GitHub Action do it, then pull again.</p>"
)


HOST_RE = re.compile(r"^[A-Za-z0-9.\-]+(:\d{1,5})?$")


def site_url() -> str:
    """Address of this site for link previews. Taken from SITE_URL, else from the request (validated, HTML-escaped later)."""
    configured = os.environ.get("SITE_URL", "").strip().rstrip("/")
    if configured.startswith("https://") or (IS_DEV and configured.startswith("http://")):
        return configured
    host = request.host
    if not HOST_RE.match(host):
        return ""  # unexpected Host header: fall back to relative addresses
    return f"{'http' if IS_DEV else 'https'}://{host}"


def serve_index():
    with open(os.path.join(STATIC_DIR, "index.html"), encoding="utf-8") as fh:
        page = fh.read()
    page = page.replace("__SITE_URL__", html.escape(site_url(), quote=True))
    resp = Response(page, mimetype="text/html")
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/", defaults={"path": ""})
@app.get("/<path:path>")
def frontend(path: str):
    if path.startswith("api/"):
        return error("Not found", 404)
    if any(part.startswith(".") for part in path.split("/")):
        return error("Not found", 404)  # never serve dot-files such as .git or .env
    index = os.path.join(STATIC_DIR, "index.html")
    if not os.path.exists(index):
        return NOT_BUILT, 503
    full = os.path.normpath(os.path.join(STATIC_DIR, path))
    if path == "index.html":
        return serve_index()
    if path and full.startswith(STATIC_DIR + os.sep) and os.path.isfile(full):
        resp = send_from_directory(STATIC_DIR, path)
        if path.startswith("assets/"):
            resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"  # hashed file names
        else:
            resp.headers["Cache-Control"] = "no-cache"  # sw.js, manifest, icons: always revalidate
        return resp
    return serve_index()  # SPA entry


if __name__ == "__main__":
    app.run(debug=True, port=5000)
