# Paste the contents of this file into your PythonAnywhere WSGI configuration file
# (Web tab -> "WSGI configuration file"), replacing everything in it.
# Change PROJECT_DIR to the folder where you cloned the repository.
import os
import sys

PROJECT_DIR = "/home/YOUR_USERNAME/expense-tracker-web"
if PROJECT_DIR not in sys.path:
    sys.path.insert(0, PROJECT_DIR)

# Optional settings:
# os.environ["ALLOW_REGISTRATION"] = "1"     # let other people create accounts too
# os.environ["SECRET_KEY"] = "long-random-string"   # otherwise one is generated in instance/secret_key

# --- E-mail for "Forgot password" (optional). Pick ONE of the two ways, remove the leading # and fill in:
# A) Gmail (free, works on free PythonAnywhere). Needs 2-step verification on the Google account, then
#    https://myaccount.google.com/apppasswords  ->  create an "App password" (16 letters, no spaces needed).
# os.environ["MAIL_USER"] = "yourname@gmail.com"
# os.environ["MAIL_PASSWORD"] = "abcdefghijklmnop"
# B) Brevo (HTTPS API, free 300 mails/day, best for avoiding Spam when used with your own domain).
#    Step-by-step guide: docs/EMAIL_SETUP.md. If both A and B are set, Brevo is used.
# os.environ["BREVO_API_KEY"] = "your-brevo-api-key"
# os.environ["MAIL_FROM"] = "no-reply@yourdomain.com"   # an address on the domain you authenticated in Brevo
# os.environ["MAIL_REPLY_TO"] = "you@yourdomain.com"    # optional
# Never commit this file with real keys in it.

from app import app as application  # noqa: E402,F401
