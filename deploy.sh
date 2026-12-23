#!/usr/bin/env bash
# One-command deploy for PythonAnywhere.   Usage:  bash ~/deploy.sh
# 1) finds the folder your website REALLY runs from (read from the WSGI file)
# 2) forces that folder to match GitHub   3) reloads the site   4) prints a report
# It never touches your data (instance/ folder).
set -u
USERNAME="${USER:-$(whoami)}"
WSGI="${WSGI_FILE:-/var/www/${USERNAME}_pythonanywhere_com_wsgi.py}"
[ -f "$WSGI" ] || WSGI="$(ls /var/www/*_wsgi.py 2>/dev/null | head -1)"
echo "WSGI file        : ${WSGI:-NOT FOUND}"
[ -n "${WSGI:-}" ] && [ -f "$WSGI" ] || { echo "!! Could not find the WSGI file. Open the Web tab and tell me the path shown there."; exit 1; }

# --- folder the site runs from
SITE_DIR="$(grep -E '^[[:space:]]*PROJECT_DIR[[:space:]]*=' "$WSGI" | head -1 | sed -E "s/.*=[[:space:]]*[\"']([^\"']+)[\"'].*/\1/")"
if [ -z "$SITE_DIR" ] || [ ! -f "$SITE_DIR/app.py" ]; then
  for c in $(grep -oE '/home/[^"'"'"' ]+' "$WSGI"); do [ -f "$c/app.py" ] && SITE_DIR="$c" && break; done
fi
[ -n "$SITE_DIR" ] && [ -f "$SITE_DIR/app.py" ] || { echo "!! Could not find app.py from the WSGI file. Here is the file:"; cat "$WSGI"; exit 1; }
echo "Site runs from   : $SITE_DIR"
cd "$SITE_DIR" || exit 1
[ -d .git ] || { echo "!! $SITE_DIR is not a git clone. Clone your repo again and point PROJECT_DIR in the WSGI file to it."; exit 1; }

echo "Git remote       : $(git remote get-url origin)"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
echo "Branch           : $BRANCH"
echo "Version BEFORE   : $(grep -h 'APP_VERSION =' app.py | head -1)"
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then echo "Note             : local edits found in tracked files; they will be replaced by the GitHub copy."; fi

git fetch origin || { echo "!! git fetch failed (message above). Check the remote URL / token."; exit 1; }
if ! git rev-parse --verify -q "origin/$BRANCH" >/dev/null; then
  for b in main master; do git rev-parse --verify -q "origin/$b" >/dev/null && BRANCH="$b" && break; done
  echo "Using branch     : $BRANCH"
fi
echo "GitHub has       : $(git show "origin/$BRANCH:frontend/src/version.ts" 2>/dev/null | grep -o "Version [0-9]*" | head -1)  (latest commit: $(git log -1 --format='%h %s | %cd' "origin/$BRANCH"))"
git reset --hard "origin/$BRANCH" >/dev/null

echo "Version AFTER    : $(grep -h 'APP_VERSION =' app.py | head -1)"
LABEL="$(grep -o "Version [0-9]*" frontend/src/version.ts | head -1)"
if [ -f static_dist/index.html ] && grep -lq "$LABEL" static_dist/assets/*.js 2>/dev/null; then
  echo "Website files    : OK (built for $LABEL)"
else
  echo "Website files    : OLD or missing -> the GitHub Action has not built $LABEL yet. Check the Actions tab on GitHub, then run this again."
fi

# make sure the WSGI file points at this folder, then reload the site
if ! grep -q "$SITE_DIR" "$WSGI"; then echo "!! WSGI does not use this folder"; fi
touch "$WSGI" && echo "Reload           : done (WSGI file touched)"
echo
echo "Now open  https://${USERNAME}.pythonanywhere.com/api/health  and check the version."
