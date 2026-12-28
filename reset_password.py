#!/usr/bin/env python3
"""Owner tool: list accounts or set a new password WITHOUT losing any data.

Run it in a PythonAnywhere Bash console, inside the project folder (with your virtualenv active):

    python reset_password.py --list           # shows the usernames (useful if you forgot yours)
    python reset_password.py YOUR_USERNAME    # asks for a new password (typing is hidden)

Only someone who can open your server console can run this, so it is safe. All devices are signed out afterwards.
If you set DATABASE_PATH in the WSGI file, set the same variable here first:  export DATABASE_PATH=/path/to/db
"""
import getpass
import sys

from werkzeug.security import generate_password_hash

import app as site


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 1
    with site.app.app_context():
        db = site.get_db()
        if sys.argv[1] == "--list":
            rows = db.execute("SELECT username, email, created_at FROM users ORDER BY id").fetchall()
            if not rows:
                print("No accounts yet.")
            for r in rows:
                print(f"{r['username']}   e-mail: {r['email'] or '-'}   (created {r['created_at']})")
            return 0
        username = sys.argv[1]
        user = db.execute("SELECT id, username FROM users WHERE username = ?", (username,)).fetchone()
        if user is None:
            print(f"No account named {username!r}. Run with --list to see the names.")
            return 1
        password = getpass.getpass("New password: ")
        if password != getpass.getpass("Repeat new password: "):
            print("The two passwords are different. Nothing was changed.")
            return 1
        problem = site._password_problem(password, user["username"])
        if problem:
            print(problem + ". Nothing was changed.")
            return 1
        db.execute(
            "UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?",
            (generate_password_hash(password, method=site.PASSWORD_METHOD), user["id"]),
        )
        db.commit()
        print(f"Password for {user['username']!r} changed. Your data is untouched. Log in with the new password.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
