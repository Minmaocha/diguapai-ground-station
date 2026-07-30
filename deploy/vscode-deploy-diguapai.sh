#!/usr/bin/env bash
set -euo pipefail

HOST_NAME="${HOST_NAME:-10.249.4.253}"
USER_NAME="${USER_NAME:-sunrise}"
REMOTE_SOURCE_DIR="${REMOTE_SOURCE_DIR:-/home/sunrise/ground-station-src}"
REMOTE_APP_DIR="${REMOTE_APP_DIR:-/opt/ground-station}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
WORK_DIR="$PROJECT_ROOT/work"
ARCHIVE="$WORK_DIR/diguapai-ground-station.tar.gz"
REMOTE="${USER_NAME}@${HOST_NAME}"

assert_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing local command: $1" >&2
    exit 1
  fi
}

assert_command ssh
assert_command scp
assert_command tar

mkdir -p "$WORK_DIR"
rm -f "$ARCHIVE"

cd "$PROJECT_ROOT"
tar -czf "$ARCHIVE" \
  public \
  docs \
  deploy \
  scripts \
  package.json \
  server.js \
  README.md

echo "Connecting to Diguapai and preparing upload..."
ssh "$REMOTE" "rm -rf '$REMOTE_SOURCE_DIR' && mkdir -p '$REMOTE_SOURCE_DIR'"

echo "Uploading project archive..."
scp "$ARCHIVE" "$REMOTE:$REMOTE_SOURCE_DIR/site.tar.gz"

echo "Installing and starting the service on Diguapai..."
ssh -t "$REMOTE" "cd '$REMOTE_SOURCE_DIR' && tar -xzf site.tar.gz && chmod +x deploy/install-diguapai.sh && bash deploy/install-diguapai.sh '$REMOTE_APP_DIR'"

echo
echo "Deployment complete."
echo "Open: http://$HOST_NAME:8080"
