import os, sys, tempfile, time, re
tmp = tempfile.mkdtemp()
os.environ.update(DATABASE_PATH=os.path.join(tmp, "t.db"), FLASK_DEBUG="1", ALLOW_REGISTRATION="1",
                  MAIL_USER="owner@example.com", MAIL_PASSWORD="x" * 16, SECRET_KEY="test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import app as site

sent = []
site.send_email = lambda to, subject, text, html_body="": sent.append((to, subject, text))
H = {"X-Requested-With": "ExpenseTracker"}

def client():
    return site.app.test_client()

def post(c, url, **body):
    return c.post(url, json=body, headers=H)

def last_code():
    time.sleep(0.15)
    return re.search(r"\b(\d{6})\b", sent[-1][2]).group(1)

def check(cond, label):
    print(("PASS " if cond else "FAIL ") + label)
    if not cond:
        global failed
        failed = True
failed = False

c = client()
r = post(c, "/api/register", username="nabil", password="S3cure-pass-1", email="Nabil@Example.com")
j = r.get_json()
check(r.status_code == 201 and j["emailPending"] == "Nabil@Example.com", "register with email sends verify mail")
check(sent and sent[-1][0] == "Nabil@Example.com" and "confirm" in sent[-1][1].lower(), "verify mail addressed correctly")
code = last_code()
check(post(c, "/api/email/verify", code="000000").status_code == 400, "wrong verify code rejected")
r = post(c, "/api/email/verify", code=code)
check(r.status_code == 200 and c.get("/api/me").get_json()["email"] == "Nabil@Example.com", "verify code saves e-mail")

# login by e-mail (case-insensitive) and username
c2 = client()
check(post(c2, "/api/login", username="nabil@example.com", password="S3cure-pass-1").status_code == 200, "login with e-mail")
check(post(client(), "/api/login", username="nabil", password="S3cure-pass-1").status_code == 200, "login with username")
check(post(client(), "/api/login", username="nabil@example.com", password="wrong").status_code == 401, "wrong password rejected")

# another account can't claim the same e-mail
c3 = client()
post(c3, "/api/register", username="second", password="An0ther-pass-2")
r = post(c3, "/api/email/request", email="nabil@example.com", currentPassword="An0ther-pass-2")
check(r.status_code == 409, "e-mail already used -> 409")
check(post(c3, "/api/email/request", email="not-an-email", currentPassword="An0ther-pass-2").status_code == 400, "bad e-mail format")
check(post(c3, "/api/email/request", email="x@example.com", currentPassword="nope").status_code == 403, "needs current password")

# forgot password: unknown user and known user give same answer
anon = client()
n = len(sent)
a = post(anon, "/api/forgot/email", identifier="ghost")
b = post(anon, "/api/forgot/email", identifier="nabil")
time.sleep(0.2)
check(a.get_json() == b.get_json() and a.status_code == b.status_code == 200, "same answer for unknown and known user")
check(len(sent) == n + 1 and sent[-1][0] == "Nabil@Example.com", "only the real account gets a mail")
code = last_code()
check("reset" in sent[-1][1].lower(), "reset mail subject")

# 60 s cooldown: second request does not send another mail
n = len(sent); post(anon, "/api/forgot/email", identifier="nabil"); time.sleep(0.2)
check(len(sent) == n, "resend cooldown")

# weak password keeps the code valid; wrong codes counted
r = post(anon, "/api/forgot/email-reset", identifier="nabil", code=code, newPassword="short")
check(r.status_code == 400 and "8 characters" in r.get_json()["error"], "weak password refused")
r = post(anon, "/api/forgot/email-reset", identifier="nabil", code="123456" if code != "123456" else "654321", newPassword="Brand-new-pass-3")
check(r.status_code == 400, "wrong code refused")
r = post(anon, "/api/forgot/email-reset", identifier="nabil@example.com", code=code, newPassword="Brand-new-pass-3")
check(r.status_code == 200, "right code resets password (by e-mail identifier)")
check(post(client(), "/api/login", username="nabil", password="Brand-new-pass-3").status_code == 200, "new password works")
check(post(client(), "/api/login", username="nabil", password="S3cure-pass-1").status_code == 401, "old password dead")
check(c.get("/api/state").status_code == 401, "old session signed out")
check(post(anon, "/api/forgot/email-reset", identifier="nabil", code=code, newPassword="Another-pass-44").status_code == 400, "code is single use")
time.sleep(0.2)
check("password was changed" in sent[-1][1].lower(), "notification mail after reset")

# 5 wrong guesses destroy the code
db = site.sqlite3.connect(os.environ["DATABASE_PATH"]); db.execute("DELETE FROM email_codes"); db.commit(); db.close()
site._recently_sent = lambda *a, **k: False
post(anon, "/api/forgot/email", identifier="nabil"); code = last_code()
bad = "111111" if code != "111111" else "222222"
for _ in range(5):
    post(anon, "/api/forgot/email-reset", identifier="nabil", code=bad, newPassword="Whatever-pass-5")
r = post(anon, "/api/forgot/email-reset", identifier="nabil", code=code, newPassword="Whatever-pass-5")
check(r.status_code in (400, 429), "code dead after 5 wrong guesses (correct code now refused)")

# expiry
site._hits.clear()
db = site.sqlite3.connect(os.environ["DATABASE_PATH"]); db.execute("DELETE FROM email_codes"); db.execute("DELETE FROM login_failures"); db.commit(); db.close()
post(anon, "/api/forgot/email", identifier="nabil"); code = last_code()
db = site.sqlite3.connect(os.environ["DATABASE_PATH"]); db.execute("UPDATE email_codes SET expires_at = 1"); db.commit(); db.close()
check(post(anon, "/api/forgot/email-reset", identifier="nabil", code=code, newPassword="Whatever-pass-5").status_code == 400, "expired code refused")

# stored only hashed
site._hits.clear()
db = site.sqlite3.connect(os.environ["DATABASE_PATH"]); db.execute("DELETE FROM email_codes"); db.commit(); db.close()
post(anon, "/api/forgot/email", identifier="nabil"); code = last_code()
db = site.sqlite3.connect(os.environ["DATABASE_PATH"]); h = db.execute("SELECT code_hash FROM email_codes").fetchone()[0]; db.close()
check(code not in h and len(h) == 64, "code stored as hash")

# recovery codes still work (fallback)
c4 = client()
r = post(c4, "/api/register", username="third", password="Third-pass-66")
rc = r.get_json()["recoveryCodes"][0]
check(post(client(), "/api/forgot/reset", username="third", recoveryCode=rc, newPassword="Third-pass-77").status_code == 200, "recovery-code reset still works")

# remove e-mail
check(post(c, "/api/login", username="nabil", password="Brand-new-pass-3").status_code == 200, "relogin")
check(post(c, "/api/email/remove", currentPassword="bad").status_code == 403, "remove needs password")
check(post(c, "/api/email/remove", currentPassword="Brand-new-pass-3").status_code == 200 and c.get("/api/me").get_json()["email"] is None, "remove e-mail")
n = len(sent); post(anon, "/api/forgot/email", identifier="nabil"); time.sleep(0.2)
check(len(sent) == n, "no e-mail on file -> nothing sent")

# mail not configured
for k in ("MAIL_USER", "MAIL_PASSWORD"): os.environ.pop(k)
check(post(anon, "/api/forgot/email", identifier="nabil").status_code == 503, "not configured -> 503")
check(client().get("/api/me").get_json()["emailConfigured"] is False, "/api/me emailConfigured false")
print("\nALL PASSED" if not failed else "\nSOME FAILED")
sys.exit(1 if failed else 0)
