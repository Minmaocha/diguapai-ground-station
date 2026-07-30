#!/usr/bin/env bash
set -euo pipefail

IFNAME="${1:-wlan0}"
CON_NAME="${CON_NAME:-diguapai-hotspot}"
SSID="${SSID:-ground-station}"
PASSWORD="${PASSWORD:-88888888}"
HOTSPOT_IP="${HOTSPOT_IP:-192.168.8.1/24}"

if ! command -v nmcli >/dev/null 2>&1; then
  echo "nmcli is required but was not found."
  exit 1
fi

if [ "${#PASSWORD}" -lt 8 ]; then
  echo "Password must be at least 8 characters."
  exit 1
fi

echo "Configuring hotspot profile '$CON_NAME' on interface '$IFNAME'..."

if nmcli -t -f NAME connection show | grep -Fxq "$CON_NAME"; then
  echo "Existing hotspot profile found. Updating it."
else
  sudo nmcli connection add type wifi ifname "$IFNAME" con-name "$CON_NAME" autoconnect yes ssid "$SSID"
fi

sudo nmcli radio wifi on
sudo nmcli connection modify "$CON_NAME" \
  connection.autoconnect yes \
  802-11-wireless.mode ap \
  802-11-wireless.band bg \
  802-11-wireless.ssid "$SSID" \
  wifi-sec.key-mgmt wpa-psk \
  wifi-sec.psk "$PASSWORD" \
  ipv4.method shared \
  ipv4.addresses "$HOTSPOT_IP" \
  ipv6.method disabled

echo "Bringing hotspot online. Your current SSH session may disconnect if it uses $IFNAME."
sudo nmcli connection up "$CON_NAME"

echo
echo "Hotspot is ready."
echo "SSID: $SSID"
echo "Password: $PASSWORD"
echo "Open http://192.168.8.1:8080 after connecting."
