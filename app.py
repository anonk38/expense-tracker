"""Expense Tracker web backend (Flask + SQLite), hardened (see SECURITY.md).

Serves the built React app from ./static_dist and a small JSON API:

    GET  /api/me                 -> who am I / may I register
    POST /api/register           -> create account (first user, or when ALLOW_REGISTRATION=1)
    POST /api/login              -> sign in
    POST /api/logout             -> sign out
    POST /api/change-password
    GET  /api/state[?since=N]    -> the user's whole ledger as one JSON document
    PUT  /api/state              -> save it (optimistic concurrency via baseVersion)

Environment variables (all optional):
    SECRET_KEY          session signing key (otherwise generated once into instance/secret_key)
    DATABASE_PATH       path of the SQLite file (default: instance/expense_tracker.db)
    ALLOW_REGISTRATION  "1" lets anyone create an account (default: only the very first one)
    CSP_DISABLE         "1" switches the Content-Security-Policy header off (emergency switch only)
    SITE_URL            full address used in link previews, e.g. https://you.pythonanywhere.com (default: detected)
"""
import html
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from collections import deque
from datetime import timedelta
from functools import wraps
from urllib.parse import urlparse

from flask import Flask, Response, g, jsonify, request, send_from_directory, session
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

APP_VERSION = "9.0.0"  # Version 9 (keep in sync with frontend/src/version.ts and CHANGELOG.md)
BASE_DIR = os.path.abspath(os.path.dirname(__file__))
INSTANCE_DIR = os.path.join(BASE_DIR, "instance")
STATIC_DIR = os.path.join(BASE_DIR, "static_dist")
os.makedirs(INSTANCE_DIR, exist_ok=True)

DATABASE_PATH = os.environ.get("DATABASE_PATH") or os.path.join(INSTANCE_DIR, "expense_tracker.db")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")
MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128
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
def registration_open(db) -> bool:
    if os.environ.get("ALLOW_REGISTRATION") == "1":
        return True
    return db.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0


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
    "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; "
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


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        uid = session.get("uid")
        if not uid:
            return error("Not signed in", 401)
        row = get_db().execute("SELECT id, username, session_version FROM users WHERE id = ?", (uid,)).fetchone()
        if row is None or session.get("sv") != row["session_version"]:
            session.clear()  # unknown user, or the password was changed on another device
            return error("Not signed in", 401)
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


# --------------------------------------------------------------------------- auth API
@app.get("/api/me")
def me():
    db = get_db()
    has_users = db.execute("SELECT COUNT(*) FROM users").fetchone()[0] > 0
    payload = {"authenticated": False, "canRegister": registration_open(db), "hasUsers": has_users}
    uid = session.get("uid")
    if uid:
        row = db.execute("SELECT username, session_version FROM users WHERE id = ?", (uid,)).fetchone()
        if row and session.get("sv") == row["session_version"]:
            payload.update(authenticated=True, username=row["username"])
    return jsonify(payload)


@app.post("/api/register")
def register():
    db = get_db()
    if not registration_open(db):
        return error("Registration is closed", 403)
    body = _json_body()
    username = str(body.get("username", "")).strip()
    password = str(body.get("password", ""))
    if not USERNAME_RE.match(username):
        return error("Username: 3-32 characters (letters, numbers, . _ -)", 400)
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
    _start_session(cur.lastrowid, 0)
    return jsonify({"username": username}), 201


@app.post("/api/login")
def login():
    db = get_db()
    body = _json_body()
    username = str(body.get("username", "")).strip()
    password = str(body.get("password", ""))
    if len(username) > 64 or len(password) > MAX_PASSWORD_LENGTH:
        return error("Wrong username or password", 401)
    if rate_limited(f"login:{client_ip()}", 30, 600) or _too_many_failures(db, username):
        db.commit()
        return error("Too many failed attempts. Try again in a few minutes.", 429)
    row = db.execute(
        "SELECT id, username, password_hash, session_version FROM users WHERE username = ?", (username,)
    ).fetchone()
    # always verify a hash, so an unknown username takes as long as a wrong password
    valid = check_password_hash(row["password_hash"] if row else DUMMY_HASH, password) and row is not None
    if not valid:
        db.execute("INSERT INTO login_failures (username, ts) VALUES (?, ?)", (username.lower(), time.time()))
        db.commit()
        app.logger.warning("failed login for %r from %s", username[:32], client_ip())
        return error("Wrong username or password", 401)
    db.execute("DELETE FROM login_failures WHERE username = ?", (username.lower(),))
    db.commit()
    _start_session(row["id"], row["session_version"])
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
