# Diguapai Hotspot Setup

Use this when the board should create its own Wi-Fi hotspot with no external network.

## What to expect

- If you switch the same Wi-Fi adapter from client mode to hotspot mode, an SSH session over Wi-Fi will disconnect immediately.
- That disconnect is normal and does not by itself mean the hotspot setup failed.
- To make the hotspot survive reboot, configure a saved NetworkManager connection with `autoconnect`.

## One-time setup on the board

Run this locally on the board, or over Ethernet, or over a serial console:

```bash
chmod +x deploy/setup-diguapai-hotspot.sh
./deploy/setup-diguapai-hotspot.sh wlan0
```

If the wireless interface is not `wlan0`, check it first:

```bash
nmcli device status
```

Then replace `wlan0` with the actual Wi-Fi interface name.

## Default hotspot settings

- SSID: `ground-station`
- Password: `88888888`
- Board IP: `192.168.8.1`
- Ground station URL: `http://192.168.8.1:8080`

## Quick checks

```bash
nmcli connection show --active
ip addr show wlan0
systemctl status ground-station.service
```

## After reboot

1. Power on the board.
2. Wait 20 to 40 seconds.
3. Connect another device to `ground-station`.
4. Open `http://192.168.8.1:8080`.
