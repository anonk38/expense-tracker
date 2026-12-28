"""Version 12 tests: admin API, tracking, suspension, safe migration. Run: python tests/test_admin.py"""
import os, sqlite3, subprocess, sys, tempfile, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
failed = False


def check(cond, label):
    global failed
    print(("PASS " if cond else "FAIL ") + label)
    failed = failed or not cond


# ---- 1. migration of an old (Version 10 style) database keeps data and adds columns
old = os.path.join(tempfile.mkdtemp(), "old.db")
con = sqlite3.connect(old)
con.executescript("""
CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL, session_version INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE app_state (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, data TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT (datetime('now')));
INSERT INTO users (username, password_hash) VALUES ('owner', 'x'), ('friend', 'y');
INSERT INTO app_state (user_id, data) VALUES (1, '{"keep":"me"}');
""")
con.commit(); con.close()
code = "import app; print('imported twice ok')"
for _ in range(2):  # starting twice must not fail
    out = subprocess.run([sys.executable, "-I", "-c", "import sys; sys.path.insert(0, %r); import app" % ROOT],
                         env={**os.environ, "DATABASE_PATH": old, "SECRET_KEY": "k", "FLASK_DEBUG": "1"},
                         capture_output=True, text=True)
    check(out.returncode == 0, "old database starts without errors (%s)" % out.stderr[-120:].strip())
con = sqlite3.connect(old); con.row_factory = sqlite3.Row
cols = [r[1] for r in con.execute("PRAGMA table_info(users)")]
check(all(c in cols for c in ("is_admin", "is_suspended", "created_at", "last_active_at", "last_login_ip", "last_device")), "all new columns added")
admins = [r["username"] for r in con.execute("SELECT username FROM users WHERE is_admin = 1")]
check(admins == ["owner"], "only the first user became admin")
check(con.execute("SELECT data FROM app_state").fetchone()[0] == '{"keep":"me"}', "existing ledger untouched")
check(con.execute("SELECT COUNT(*) FROM sqlite_master WHERE name='app_settings'").fetchone()[0] == 1, "app_settings table exists")
con.close()

# ---- 2. API tests on a fresh database
tmp = tempfile.mkdtemp()
os.environ.update(DATABASE_PATH=os.path.join(tmp, "t.db"), FLASK_DEBUG="1", SECRET_KEY="test-secret", ALLOW_REGISTRATION="1")
sys.path.insert(0, ROOT)
import app as site

H = {"X-Requested-With": "ExpenseTracker"}
ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"
WINDESK = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36 Edg/124.0"


def new_client(ua=WINDESK, ip="203.0.113.7", extra=None):
    c = site.app.test_client()
    c.environ_base["HTTP_USER_AGENT"] = ua
    c.environ_base["HTTP_X_FORWARDED_FOR"] = "6.6.6.6, " + ip  # first entry is attacker-controlled
    c._extra = extra or {}
    return c


def call(c, method, url, **body):
    return getattr(c, method)(url, json=body if method != "get" else None, headers={**H, **c._extra})


admin = new_client()
r = call(admin, "post", "/api/register", username="owner", password="Owner-pass-12345")
check(r.status_code == 201, "first account registers")
me = call(admin, "get", "/api/me").get_json()
check(me["isAdmin"] is True and me["is_admin"] is True, "first user is admin in /api/me")

ua_android = new_client(ANDROID, "198.51.100.9")
ua_ios = new_client(IPHONE, "198.51.100.10")
ua_win = new_client(WINDESK, "198.51.100.11", {"X-App-Client": "windows-app"})
for name, cl in (("andy", ua_android), ("ivy", ua_ios), ("wendy", ua_win)):
    check(call(cl, "post", "/api/register", username=name, password="Passw0rd-%s-99" % name).status_code == 201, "register " + name)
check(call(ua_android, "get", "/api/me").get_json()["isAdmin"] is False, "ordinary user is not admin")

# privacy: put a ledger with a recognisable amount, it must never appear in admin output
call(ua_android, "put", "/api/state", data={"accounts": [], "expenses": [{"title": "SECRET-LUNCH-4242", "amount": 4242}], "plannedTransactions": [], "debtsDues": [], "customCategories": []}, baseVersion=0)

ov = call(admin, "get", "/api/admin/overview")
j = ov.get_json()
check(ov.status_code == 200 and j["stats"]["total_users"] == 4, "overview counts users")
check("SECRET-LUNCH" not in ov.get_data(as_text=True) and "4242" not in ov.get_data(as_text=True), "no ledger data in overview")
plat = {u["username"]: u["platform"] for u in j["users"]}
check(plat == {"owner": "web", "andy": "android", "ivy": "ios", "wendy": "windows"}, "platform detection %s" % plat)
check({u["username"]: u["last_device"] for u in j["users"]}["wendy"] == "Windows App", "X-App-Client => Windows App")
ips = {u["username"]: u["last_login_ip"] for u in j["users"]}
check(ips["andy"] == "198.51.100.9", "IP is the proxy-appended (last) X-Forwarded-For entry")
check(j["stats"]["online_now"] == 4 and j["stats"]["active_today"] == 4, "online / active counters")
check(j["stats"]["platforms"]["android"] == 1 and j["stats"]["platforms"]["ios"] == 1, "platform split")
check(set(j["users"][0]) >= {"id", "username", "recovery_email", "is_admin", "is_suspended", "created_at", "last_active_at", "last_login_ip", "last_device"}, "user fields as specified")

# access control
check(call(ua_android, "get", "/api/admin/overview").status_code == 404, "ordinary user gets 404 on admin API")
check(new_client().get("/api/admin/overview", headers=H).status_code == 401, "anonymous gets 401")
check(admin.get("/api/admin/overview").status_code == 400, "admin GET without CSRF header refused")
uid = {u["username"]: u["id"] for u in j["users"]}
check(call(ua_android, "post", "/api/admin/users/%d/toggle-suspend" % uid["ivy"]).status_code == 404, "user cannot suspend others")
check(call(admin, "post", "/api/admin/users/%d/toggle-suspend" % uid["owner"]).status_code == 400, "cannot suspend yourself")
check(call(admin, "delete", "/api/admin/users/%d" % uid["owner"], confirmUsername="owner").status_code == 400, "cannot delete yourself")

# suspend / reactivate
r = call(admin, "post", "/api/admin/users/%d/toggle-suspend" % uid["andy"])
check(r.get_json()["is_suspended"] is True, "suspend")
r = call(ua_android, "get", "/api/state")
check(r.status_code == 401 and r.get_json().get("suspended") is True and "suspended" in r.get_json()["error"], "suspended user blocked on /api/state with a clear message")
m = call(ua_android, "get", "/api/me").get_json()
check(m["authenticated"] is False and m.get("suspended") is True, "/api/me reports suspension")
r = call(new_client(ANDROID), "post", "/api/login", username="andy", password="Passw0rd-andy-99")
check(r.status_code == 403 and "suspended" in r.get_json()["error"], "suspended user cannot log in")
check(call(new_client(), "post", "/api/login", username="andy", password="wrong").status_code == 401, "wrong password still looks the same")
check(call(admin, "post", "/api/admin/users/%d/toggle-suspend" % uid["andy"]).get_json()["is_suspended"] is False, "reactivate")
check(call(new_client(ANDROID), "post", "/api/login", username="andy", password="Passw0rd-andy-99").status_code == 200, "reactivated user logs in")

# password reset
r = call(admin, "post", "/api/admin/users/%d/reset-password" % uid["ivy"])
tmp_pw = r.get_json().get("temporary_password")
check(r.status_code == 200 and tmp_pw and len(tmp_pw) >= 10, "generated temporary password returned once")
check(call(ua_ios, "get", "/api/state").status_code == 401, "reset signs the user out")
check(call(new_client(), "post", "/api/login", username="ivy", password="Passw0rd-ivy-99").status_code == 401, "old password dead")
check(call(new_client(), "post", "/api/login", username="ivy", password=tmp_pw).status_code == 200, "temporary password works")
r = call(admin, "post", "/api/admin/users/%d/reset-password" % uid["ivy"], newPassword="short")
check(r.status_code == 400, "weak custom password refused")
r = call(admin, "post", "/api/admin/users/%d/reset-password" % uid["ivy"], newPassword="Chosen-by-admin-77")
check(r.status_code == 200 and "temporary_password" not in r.get_json(), "custom password accepted, not echoed")

# registration switch
check(call(admin, "post", "/api/admin/settings", allowRegistration=False).get_json()["allow_registration"] is False, "switch registration off")
check(call(new_client(), "post", "/api/register", username="late", password="Late-pass-12345").status_code == 403, "registration closed (overrides ALLOW_REGISTRATION=1)")
check(call(new_client(), "get", "/api/me").get_json()["canRegister"] is False, "/api/me canRegister false")
check(call(admin, "post", "/api/admin/settings", allowRegistration="yes").status_code == 400, "setting must be boolean")
call(admin, "post", "/api/admin/settings", allowRegistration=True)
check(call(new_client(), "post", "/api/register", username="late", password="Late-pass-12345").status_code == 201, "registration open again")

# delete
r = call(admin, "delete", "/api/admin/users/%d" % uid["wendy"], confirmUsername="nope")
check(r.status_code == 400, "delete needs the username typed back")
r = call(admin, "delete", "/api/admin/users/%d" % uid["andy"], confirmUsername="ANDY")
check(r.status_code == 200, "delete user")
db = sqlite3.connect(os.environ["DATABASE_PATH"])
check(db.execute("SELECT COUNT(*) FROM app_state WHERE user_id = ?", (uid["andy"],)).fetchone()[0] == 0, "ledger deleted with the user")
check(db.execute("SELECT COUNT(*) FROM recovery_codes WHERE user_id = ?", (uid["andy"],)).fetchone()[0] == 0, "recovery codes deleted too")
db.close()

# backup
r = call(admin, "get", "/api/admin/backup-db")
check(r.status_code == 200 and r.data[:15] == b"SQLite format 3" and "attachment" in r.headers["Content-Disposition"], "backup is a SQLite file download")
snap = os.path.join(tmp, "snap.db"); open(snap, "wb").write(r.data)
check(sqlite3.connect(snap).execute("SELECT COUNT(*) FROM users").fetchone()[0] >= 3, "backup contains the users")
check(not [f for f in os.listdir(site.INSTANCE_DIR) if f.endswith(".bak")], "no temp files left behind")
check(call(ua_win, "get", "/api/admin/backup-db").status_code == 404, "backup is admin only")

# misc
check("https://ipwho.is" in site.app.test_client().get("/api/health").headers["Content-Security-Policy"], "CSP allows ipwho.is")
check(site.app.test_client().get("/api/health").get_json()["version"] == "12.0.0", "health reports Version 12")
print("\nALL PASSED" if not failed else "\nSOME FAILED")
sys.exit(1 if failed else 0)
