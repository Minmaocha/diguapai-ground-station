#!/usr/bin/env bash
set -euo pipefail

HOST_NAME="${HOST_NAME:-10.249.4.253}"
USER_NAME="${USER_NAME:-sunrise}"
REMOTE="${USER_NAME}@${HOST_NAME}"

if ! command -v ssh >/dev/null 2>&1; then
  echo "Missing local command: ssh" >&2
  exit 1
fi

ssh -t "$REMOTE" "systemctl --no-pager --full status ground-station.service"
