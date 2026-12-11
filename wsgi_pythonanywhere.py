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

from app import app as application  # noqa: E402,F401
