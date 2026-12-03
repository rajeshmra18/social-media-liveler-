#!/usr/bin/env bash
# Puts the newest "main" on this server and restarts the site. GitHub Actions runs it over SSH after
# the checks pass; it can also be run by hand on the server:  bash ~/liveler/deploy/server-deploy.sh
set -euo pipefail

# Everything is inside a function so the whole file is read before "git" replaces it with a newer copy
main() {
  local backend="$HOME/liveler/backend"
  local backups="$HOME/liveler-backups"

  # GitHub Actions sends "deploy <commit>": the commit it just checked. Run by hand there is none.
  local expected=""
  read -r _ expected _ <<< "${SSH_ORIGINAL_COMMAND:-}" || true
  if [ -n "$expected" ] && ! [[ "$expected" =~ ^[0-9a-f]{40}$ ]]; then
    echo "Not a commit: $expected"
    exit 1
  fi

  cd "$HOME/liveler"
  git fetch --quiet origin main
  git checkout --quiet main
  # Stops here, changing nothing, if files were edited on the server
  git merge --ff-only origin/main

  # The server must now hold the commit GitHub checked (or a newer one). If not, it is fetching from the
  # wrong place and would only restart old code, so stop before restarting anything.
  if [ -n "$expected" ] && ! git merge-base --is-ancestor "$expected" HEAD 2>/dev/null; then
    echo "The server did not get commit ${expected:0:7}: it has $(git log -1 --format='%h %s')."
    echo "It fetches from: $(git remote get-url origin)"
    echo "Fix:  git -C ~/liveler remote set-url origin <the GitHub repository address>"
    exit 1
  fi

  cd "$backend"
  ./env/bin/pip install --quiet -r requirements.txt
  ./env/bin/python manage.py check

  # A copy of the database from just before any change to its tables; the newest 7 are kept
  if [ -f db.sqlite3 ]; then
    mkdir -p "$backups"
    ./env/bin/python - "$backups/db-$(date -u +%Y%m%d-%H%M%S).sqlite3" <<'PY'
import sqlite3, sys
source, copy = sqlite3.connect("db.sqlite3"), sqlite3.connect(sys.argv[1])
with copy:
    source.backup(copy)
PY
    ls -1t "$backups"/db-*.sqlite3 | tail -n +8 | xargs -r rm --
  fi

  ./env/bin/python manage.py migrate --noinput
  ./env/bin/python manage.py collectstatic --noinput --verbosity 0

  sudo -n systemctl restart liveler
  sleep 5
  if ! systemctl is-active --quiet liveler; then
    echo "The site did not start. Last log lines:"
    sudo -n journalctl -u liveler -n 30 --no-pager
    exit 1
  fi
  echo "Deployed $(git -C "$HOME/liveler" log -1 --format='%h %s')"
}

main "$@"
exit
