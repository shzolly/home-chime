#!/usr/bin/env bash
# Pull the newest Home Chime code and restart the dashboard service.
#
# Installed on the Raspberry Pi by deploy/home-chime-update.timer. The kiosk
# reloads itself when the build fingerprint changes, so no one has to touch the
# wall display after an update.
set -euo pipefail

APP_DIR="${HOME_CHIME_APP_DIR:-/home/pi/home-chime}"
APP_USER="${HOME_CHIME_APP_USER:-pi}"
SERVICE="${HOME_CHIME_SERVICE:-home-chime}"

if [ ! -d "$APP_DIR/.git" ]; then
  echo "Home Chime checkout not found at $APP_DIR." >&2
  exit 1
fi

cd "$APP_DIR"

# The timer runs as root but the checkout belongs to the normal Pi user. Git
# refuses to work in another user's repository, so step down to that user.
as_app_user() {
  if [ "$(id -u)" = "0" ]; then
    runuser -u "$APP_USER" -- env HOME="$(getent passwd "$APP_USER" | cut -d: -f6)" "$@"
  else
    "$@"
  fi
}

# Hand back anything an earlier root-owned run left behind.
if [ "$(id -u)" = "0" ]; then
  chown -R "$APP_USER":"$(id -gn "$APP_USER")" "$APP_DIR"
fi

# Never fight with hand edits on the Pi; a dirty checkout is left untouched.
changes="$(as_app_user git status --porcelain --untracked-files=no)"
if [ -n "$changes" ]; then
  echo "Skipping update: $APP_DIR has tracked local changes." >&2
  exit 0
fi

before="$(as_app_user git rev-parse HEAD)"
as_app_user git pull --ff-only --quiet
after="$(as_app_user git rev-parse HEAD)"

if [ "$before" = "$after" ]; then
  echo "Already up to date at ${after:0:8}."
  exit 0
fi

# Home Chime has no runtime dependencies today; this keeps a future dependency
# from being forgotten. It never rewrites package-lock.json in the checkout.
as_app_user npm install --omit=dev --no-package-lock --no-audit --no-fund >/dev/null 2>&1 || true

# Restart only a dashboard that is already running. A plain restart would also
# start one that was deliberately left stopped.
systemctl try-restart "$SERVICE"
echo "Updated ${before:0:8} -> ${after:0:8}; $SERVICE is $(systemctl is-active "$SERVICE" || true)."
