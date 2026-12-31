"""Version 14 tests: Brevo/SMTP payloads and headers, failure hints, admin test-email button (mail design is the owner's).
Run: python tests/test_mail_v14.py"""
import io, json, os, re, sys, tempfile, time, urllib.error

tmp = tempfile.mkdtemp()
os.environ.update(DATABASE_PATH=os.path.join(tmp, "t.db"), FLASK_DEBUG="1", SECRET_KEY="test-secret")
for k in ("BREVO_API_KEY", "MAIL_FROM", "MAIL_USER", "MAIL_PASSWORD", "MAIL_REPLY_TO"):
    os.environ.pop(k, None)
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import app as site

failed = False
H = {"X-Requested-With": "ExpenseTracker"}


def check(cond, label):
    global failed
    print(("PASS " if cond else "FAIL ") + label)
    failed = failed or not cond


# ---- 1. subjects, text and HTML (the design chosen by the owner)
s_verify, t_verify, h_verify = site._mail_text("verify", "123456")
s_reset, t_reset, h_reset = site._mail_text("reset", "654321")
check(s_verify == "Confirm Your E-mail Address" and s_reset == "Your Password Reset Code", "subjects are clear")
for label, text, html_, code in (("verify", t_verify, h_verify, "123456"), ("reset", t_reset, h_reset, "654321")):
    check(code in text and "http" not in text.lower(), f"{label} plain text has the code and no links")
    check(code in html_ and "<script" not in html_.lower() and "<a " not in html_.lower(), f"{label} html has the code, no script, no links")
evil = site._build_code_html("<b>x</b>", "1<2", "a&b")
check("&lt;b&gt;" in evil and "<b>x</b>" not in evil and "1&lt;2" in evil and "a&amp;b" in evil, "html design escapes everything")

# ---- 2. SMTP path builds a proper multipart mail
os.environ.update(MAIL_USER="owner@example.com", MAIL_PASSWORD="x" * 16, MAIL_REPLY_TO="help@example.com")
captured = {}


class FakeSMTP:
    def __init__(self, host, port, timeout=0): captured["host"], captured["port"] = host, port
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def starttls(self, context=None): captured["tls"] = True
    def login(self, u, p): captured["login"] = u
    def send_message(self, msg): captured["msg"] = msg


real_smtp = site.smtplib.SMTP
site.smtplib.SMTP = FakeSMTP
site.send_email("user@example.com", s_verify, t_verify, h_verify)
site.smtplib.SMTP = real_smtp
m = captured["msg"]
check(captured.get("tls") and captured["login"] == "owner@example.com" and captured["host"] == "smtp.gmail.com", "smtp: TLS + login + gmail host")
check(m["Subject"] == s_verify and m["To"] == "user@example.com" and "owner@example.com" in m["From"], "smtp: subject/to/from")
check(m.is_multipart() and {p.get_content_type() for p in m.walk()} >= {"text/plain", "text/html"}, "smtp: text + html parts")
check(m["Date"] and m["Message-ID"] and m["Message-ID"].endswith("@example.com>"), "smtp: Date and Message-ID (sender domain)")
check(m["Auto-Submitted"] == "auto-generated" and m["Reply-To"] == "help@example.com", "smtp: Auto-Submitted and Reply-To")

# ---- 4. Brevo path
for k in ("MAIL_USER", "MAIL_PASSWORD"):
    os.environ.pop(k)
os.environ.update(BREVO_API_KEY="test-brevo-key-SECRETVALUE", MAIL_FROM="no-reply@example.com", MAIL_FROM_NAME="Expense Tracker")
sent_req = {}


class FakeResp:
    def __enter__(self): return self
    def __exit__(self, *a): return False


def fake_urlopen(req, timeout=0):
    sent_req["url"], sent_req["headers"], sent_req["data"] = req.full_url, dict(req.header_items()), json.loads(req.data)
    return FakeResp()


real_urlopen = site.urllib.request.urlopen
site.urllib.request.urlopen = fake_urlopen
site.send_email("user@example.com", s_reset, t_reset, h_reset)
d = sent_req["data"]
check(sent_req["url"] == "https://api.brevo.com/v3/smtp/email" and sent_req["headers"].get("Api-key") == "test-brevo-key-SECRETVALUE", "brevo: endpoint + api-key header")
check(d["subject"] == s_reset and d["textContent"] == t_reset and d["htmlContent"] == h_reset, "brevo: text and html content")
check(d["sender"]["email"] == "no-reply@example.com" and d["replyTo"]["email"] == "help@example.com", "brevo: sender and reply-to")

# ---- 5. failure hints never contain secrets
def raise_http(code, body):
    def f(req, timeout=0):
        raise urllib.error.HTTPError(req.full_url, code, "x", {}, io.BytesIO(json.dumps({"message": body}).encode()))
    return f

site.urllib.request.urlopen = raise_http(401, "Key not found")
try:
    site.send_email("user@example.com", "s", "b"); ok = False
except site.MailError as e:
    ok = "401" in e.hint and "BREVO_API_KEY" in e.hint and "SECRETVALUE" not in e.hint and "SECRETVALUE" not in str(e)
check(ok, "401 hint tells what to check, no secret in it")
site.urllib.request.urlopen = raise_http(400, "sender not valid")
try:
    site.send_email("user@example.com", "s", "b"); ok = False
except site.MailError as e:
    ok = "400" in e.hint and "sender not valid" in e.hint
check(ok, "400 hint passes Brevo's reason on")

# ---- 6. admin test-email button
site.urllib.request.urlopen = fake_urlopen
admin = site.app.test_client()
r = admin.post("/api/register", json={"username": "owner", "password": "Own3r-pass-99"}, headers=H)
check(r.status_code == 201, "first account created (admin)")
other = site.app.test_client()
os.environ["ALLOW_REGISTRATION"] = "1"
other.post("/api/register", json={"username": "friend", "password": "Fr1end-pass-99"}, headers=H)
check(other.post("/api/admin/test-email", json={"to": "a@example.com"}, headers=H).status_code == 404, "non-admin cannot use test-email")
check(site.app.test_client().post("/api/admin/test-email", json={}, headers=H).status_code in (401, 404), "anonymous cannot use test-email")
ov = admin.get("/api/admin/overview", headers=H).get_json()
check(ov["mail"] == {"configured": True, "provider": "brevo", "sender": "no-reply@example.com"}, "overview shows mail provider")
check("SECRETVALUE" not in json.dumps(ov), "overview never contains the key")
r = admin.post("/api/admin/test-email", json={"to": "me@example.com"}, headers=H).get_json()
check(r["ok"] is True and r["provider"] == "brevo" and "me@example.com" in r["detail"], "admin test mail succeeds")
check(sent_req["data"]["to"][0]["email"] == "me@example.com" and "test" in sent_req["data"]["subject"].lower() and "123456" in sent_req["data"]["htmlContent"], "test mail sent to the typed address, in the owner's design")
check(admin.post("/api/admin/test-email", json={"to": "not-an-address"}, headers=H).status_code == 400, "bad address refused")
check(admin.post("/api/admin/test-email", json={}, headers=H).status_code == 400, "no address and no account e-mail -> asks for one")
site.urllib.request.urlopen = raise_http(403, "sender not verified")
r = admin.post("/api/admin/test-email", json={"to": "me@example.com"}, headers=H).get_json()
check(r["ok"] is False and "403" in r["detail"] and "SECRETVALUE" not in json.dumps(r), "failure explained, no secret")
for _ in range(5):
    last = admin.post("/api/admin/test-email", json={"to": "me@example.com"}, headers=H)
check(last.status_code == 429, "test-email is rate limited")
site.urllib.request.urlopen = real_urlopen
os.environ.pop("BREVO_API_KEY"); os.environ.pop("MAIL_FROM")
site._hits.clear()
r = admin.post("/api/admin/test-email", json={"to": "me@example.com"}, headers=H).get_json()
check(r["ok"] is False and r["provider"] == "none" and "BREVO_API_KEY" in r["detail"], "not configured: explains what to add")

print("\nSOME FAILED" if failed else "\nALL PASSED")
sys.exit(1 if failed else 0)
