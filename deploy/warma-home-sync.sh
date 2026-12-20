#!/bin/bash
set -euo pipefail

root=/var/www/warma/releases/06b0788
page="$root/index.html"
unit=warma-home-sync
program=/usr/local/sbin/$unit
state=/var/lib/$unit
api_url=https://api.github.com/repos/liubai5784/04/contents/index.html?ref=main
raw_url=https://raw.githubusercontent.com/liubai5784/04/main/index.html

valid_home() {
  grep -Fqi '<!doctype html>' "$1" &&
  grep -Fq '</html>' "$1" &&
  grep -Fq '留白的作品空间' "$1"
}

sync_home() (
  candidate=$(mktemp "$root/.warma-home.XXXXXXXX")
  trap 'rm -f "$candidate"' EXIT
  # GitHub API is preferred; raw.githubusercontent.com may be unreachable.
  if ! curl -4 -fsSL --connect-timeout 8 --max-time 20 \
    -H 'Accept: application/vnd.github.raw+json' "$api_url" -o "$candidate" || ! valid_home "$candidate"; then
    echo 'API download unavailable or invalid; trying raw GitHub URL.' >&2
    curl -4 -fsSL --connect-timeout 8 --max-time 20 "$raw_url" -o "$candidate"
    valid_home "$candidate"
  fi
  if cmp -s "$candidate" "$page"; then
    echo "Homepage already up to date."
    exit 0
  fi
  cp -p -- "$page" "$state/previous.html.tmp"
  mv -f -- "$state/previous.html.tmp" "$state/previous.html"
  chmod --reference="$page" "$candidate"
  chown --reference="$page" "$candidate"
  mv -fT -- "$candidate" "$page"
  echo "Homepage updated successfully."
)

case "${1:-}" in
  sync) sync_home ;;
  install)
    test "$(id -u)" = 0
    test -f "$page"
    test ! -L "$page"
    grep -Fq '留白的作品空间' "$page"
    install -d -m 700 "$state"
    install -m 755 "$0" "$program.new"
    mv -f "$program.new" "$program"
    cat > "/etc/systemd/system/$unit.service" <<EOF
[Unit]
Description=Update the warma.net.cn homepage
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
ExecStart=$program sync
ProtectSystem=strict
ReadWritePaths=$root $state
ProtectHome=true
PrivateTmp=true
NoNewPrivileges=true
EOF
    cat > "/etc/systemd/system/$unit.timer" <<EOF
[Unit]
Description=Check for warma.net.cn homepage changes
[Timer]
OnBootSec=2min
OnUnitInactiveSec=5min
[Install]
WantedBy=timers.target
EOF
    systemctl daemon-reload
    systemctl enable --now "$unit.timer"
    systemctl start "$unit.service"
    systemctl is-active "$unit.timer"
    echo '首页已同步，自动更新已启动。'
    ;;
  *) echo "Usage: $0 install|sync" >&2; exit 2 ;;
esac
