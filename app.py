"""Expense Tracker web backend (Flask + SQLite).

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
"""
import json
import os
import re
import secrets
import sqlite3
import time
from datetime import timedelta
from functools import wraps

from flask import Flask, g, jsonify, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

APP_VERSION = "5.0.0"  # Version 5 (keep in sync with frontend/src/version.ts and CHANGELOG.md)
BASE_DIR = os.path.abspath(os.path.dirname(__file__))
INSTANCE_DIR = os.path.join(BASE_DIR, "instance")
STATIC_DIR = os.path.join(BASE_DIR, "static_dist")
os.makedirs(INSTANCE_DIR, exist_ok=True)

DATABASE_PATH = os.environ.get("DATABASE_PATH") or os.path.join(INSTANCE_DIR, "expense_tracker.db")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")
MIN_PASSWORD_LENGTH = 8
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
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("FLASK_DEBUG") != "1",  # HTTPS only (PythonAnywhere is HTTPS)
)


# --------------------------------------------------------------------------- database
def get_db() -> sqlite3.Connection:
    if "db" not in g:
        g.db = sqlite3.connect(DATABASE_PATH, timeout=15)
        g.db.row_factory = sqlite3.Row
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
        conn.commit()
    finally:
        conn.close()


init_db()


# --------------------------------------------------------------------------- helpers
def registration_open(db) -> bool:
    if os.environ.get("ALLOW_REGISTRATION") == "1":
        return True
    return db.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0


def error(message: str, status: int, **extra):
    return jsonify({"error": message, **extra}), status


@app.before_request
def csrf_guard():
    """Mutating API calls must come from our own JS (custom header => needs a CORS preflight)."""
    if request.method in ("POST", "PUT", "PATCH", "DELETE") and request.path.startswith("/api/"):
        if request.headers.get("X-Requested-With") != "ExpenseTracker":
            return error("Bad request", 400)


@app.after_request
def security_headers(resp):
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    resp.headers.setdefault("Referrer-Policy", "same-origin")
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        uid = session.get("uid")
        if not uid:
            return error("Not signed in", 401)
        row = get_db().execute("SELECT id, username FROM users WHERE id = ?", (uid,)).fetchone()
        if row is None:
            session.clear()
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


def _start_session(user_id: int) -> None:
    session.clear()
    session["uid"] = user_id
    session.permanent = True


# --------------------------------------------------------------------------- auth API
@app.get("/api/me")
def me():
    db = get_db()
    has_users = db.execute("SELECT COUNT(*) FROM users").fetchone()[0] > 0
    payload = {"authenticated": False, "canRegister": registration_open(db), "hasUsers": has_users}
    uid = session.get("uid")
    if uid:
        row = db.execute("SELECT username FROM users WHERE id = ?", (uid,)).fetchone()
        if row:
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
    if len(password) < MIN_PASSWORD_LENGTH:
        return error(f"Password must be at least {MIN_PASSWORD_LENGTH} characters", 400)
    try:
        cur = db.execute(
            "INSERT INTO users (username, password_hash) VALUES (?, ?)",
            (username, generate_password_hash(password, method=PASSWORD_METHOD)),
        )
        db.commit()
    except sqlite3.IntegrityError:
        return error("That username is already taken", 409)
    _start_session(cur.lastrowid)
    return jsonify({"username": username}), 201


@app.post("/api/login")
def login():
    db = get_db()
    body = _json_body()
    username = str(body.get("username", "")).strip()
    password = str(body.get("password", ""))
    if _too_many_failures(db, username):
        db.commit()
        return error("Too many failed attempts. Try again in a few minutes.", 429)
    row = db.execute("SELECT id, username, password_hash FROM users WHERE username = ?", (username,)).fetchone()
    if row is None or not check_password_hash(row["password_hash"], password):
        db.execute("INSERT INTO login_failures (username, ts) VALUES (?, ?)", (username.lower(), time.time()))
        db.commit()
        return error("Wrong username or password", 401)
    db.execute("DELETE FROM login_failures WHERE username = ?", (username.lower(),))
    db.commit()
    _start_session(row["id"])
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
    row = db.execute("SELECT password_hash FROM users WHERE id = ?", (g.user["id"],)).fetchone()
    if not check_password_hash(row["password_hash"], current):
        return error("Current password is wrong", 403)
    if len(new) < MIN_PASSWORD_LENGTH:
        return error(f"New password must be at least {MIN_PASSWORD_LENGTH} characters", 400)
    db.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        (generate_password_hash(new, method=PASSWORD_METHOD), g.user["id"]),
    )
    db.commit()
    return jsonify({"ok": True})


# --------------------------------------------------------------------------- ledger API
LIST_KEYS = ("accounts", "expenses", "plannedTransactions", "debtsDues", "customCategories")


def _valid_state(data) -> bool:
    return isinstance(data, dict) and all(isinstance(data.get(k, []), list) for k in LIST_KEYS)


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


@app.errorhandler(413)
def too_large(_e):
    return error("Data is too large", 413)


# --------------------------------------------------------------------------- frontend
NOT_BUILT = (
    "<h2>Frontend not built yet</h2>"
    "<p>The API is running, but <code>static_dist/index.html</code> is missing. "
    "Build the React app (<code>cd frontend &amp;&amp; npm install &amp;&amp; npm run build</code>) "
    "or let the GitHub Action do it, then pull again.</p>"
)


@app.get("/", defaults={"path": ""})
@app.get("/<path:path>")
def frontend(path: str):
    if path.startswith("api/"):
        return error("Not found", 404)
    index = os.path.join(STATIC_DIR, "index.html")
    if not os.path.exists(index):
        return NOT_BUILT, 503
    full = os.path.normpath(os.path.join(STATIC_DIR, path))
    if path and full.startswith(STATIC_DIR + os.sep) and os.path.isfile(full):
        resp = send_from_directory(STATIC_DIR, path)
        if path.startswith("assets/"):
            resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"  # hashed file names
        else:
            resp.headers["Cache-Control"] = "no-cache"  # sw.js, manifest, icons: always revalidate
        return resp
    resp = send_from_directory(STATIC_DIR, "index.html")  # SPA entry
    resp.headers["Cache-Control"] = "no-cache"
    return resp


if __name__ == "__main__":
    app.run(debug=True, port=5000)
