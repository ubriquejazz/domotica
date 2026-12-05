#!/usr/bin/env bash
set -euo pipefail

IFACE="${IFACE:-wlan0}"

# Index 0 and Index 1: "ProfileName|SSID|Password"
WIFIS=(
  "wifi0|Flybox_3AE8|34823743"
  "wifi1|TP-Link_4F3A|5ve4kvD7"
)

sync_profile() {
  local idx="$1"
  IFS='|' read -r name ssid psk <<< "${WIFIS[$idx]}"

  if nmcli -t -f NAME connection show | grep -Fxq "$name"; then
    sudo nmcli connection modify "$name" \
      connection.interface-name "$IFACE" \
      802-11-wireless.ssid "$ssid" \
      wifi-sec.key-mgmt wpa-psk \
      wifi-sec.psk "$psk"
  else
    sudo nmcli connection add type wifi \
      con-name "$name" \
      ifname "$IFACE" \
      ssid "$ssid" \
      wifi-sec.key-mgmt wpa-psk \
      wifi-sec.psk "$psk"
  fi
}

sync_all() {
  for i in "${!WIFIS[@]}"; do
    sync_profile "$i"
  done
  echo "Synced ${#WIFIS[@]} Wi-Fi profiles."
}

use_wifi() {
  local idx="${1:-}"
  if [[ ! "$idx" =~ ^[01]$ ]]; then
    echo "Usage: $0 use 0|1" >&2
    exit 1
  fi
  IFS='|' read -r name ssid _ <<< "${WIFIS[$idx]}"
  sudo nmcli connection up "$name"
  echo "Active Wi-Fi [$idx]: $name ($ssid)"
}

case "${1:-}" in
  sync)
    sync_all
    if [[ $# -ge 2 ]]; then
      use_wifi "$2"
    fi
    ;;
  use)
    use_wifi "${2:-}"
    ;;
  *)
    echo "Usage:" >&2
    echo "  $0 sync [0|1]   Add/update all profiles (optionally activate 0 or 1)" >&2
    echo "  $0 use 0|1      Activate profile 0 or 1" >&2
    exit 1
    ;;
esac