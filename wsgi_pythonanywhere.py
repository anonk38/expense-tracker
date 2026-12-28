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
# B) Brevo (HTTPS API, free 300 mails/day). Create an API key and verify a sender address in Brevo.
# os.environ["BREVO_API_KEY"] = "xkeysib-..."
# os.environ["MAIL_FROM"] = "the-address-you-verified-in-brevo@example.com"

from app import app as application  # noqa: E402,F401
