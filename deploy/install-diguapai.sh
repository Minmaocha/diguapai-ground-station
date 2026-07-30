#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${1:-/opt/ground-station}"
SERVICE_NAME="ground-station.service"

ensure_node() {
  local need_install=0
  local node_major=0

  if command -v node >/dev/null 2>&1; then
    node_major="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
  else
    need_install=1
  fi

  if [ "$node_major" -lt 20 ]; then
    need_install=1
  fi

  if [ "$need_install" -eq 0 ]; then
    echo "Using existing Node.js $(node -v)"
    return
  fi

  if ! command -v apt >/dev/null 2>&1; then
    echo "Node.js 20+ is required, and automatic installation currently supports apt-based systems only."
    exit 1
  fi

  echo "Node.js 20+ not found. Installing Node.js 20..."
  sudo apt update
  sudo apt install -y curl ca-certificates

  local setup_script
  setup_script="$(mktemp)"
  curl -fsSL https://deb.nodesource.com/setup_20.x -o "$setup_script"
  sudo -E bash "$setup_script"
  rm -f "$setup_script"

  sudo apt install -y nodejs
  echo "Node.js installation complete: $(node -v)"
}

ensure_node

sudo mkdir -p "$APP_DIR"
if command -v rsync >/dev/null 2>&1; then
  sudo rsync -a --delete ./ "$APP_DIR"/
else
  sudo find "$APP_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  sudo tar -cf - . | (cd "$APP_DIR" && sudo tar -xf -)
fi
sudo sed "s|__APP_DIR__|$APP_DIR|g" deploy/ground-station.service | sudo tee "/etc/systemd/system/$SERVICE_NAME" >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable --now "$SERVICE_NAME"

echo "Ground station deployed to $APP_DIR"
echo "Open http://<board-ip>:8080 in your browser."
