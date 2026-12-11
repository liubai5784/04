#!/bin/bash
set -euo pipefail

root=/var/www/warma/releases/06b0788
page="$root/index.html"
unit=warma-home-sync
program=/usr/local/sbin/$unit
state=/var/lib/$unit
url=https://raw.githubusercontent.com/liubai5784/04/main/index.html

sync_home() (
  candidate=$(mktemp "$root/.warma-home.XXXXXXXX")
  trap 'rm -f "$candidate"' EXIT
  curl -fsSL --retry 2 --connect-timeout 8 --max-time 30 "$url" -o "$candidate"
  grep -Fqi '<!doctype html>' "$candidate"
  grep -Fq '</html>' "$candidate"
  if cmp -s "$candidate" "$page"; then exit 0; fi
  cp -p -- "$page" "$state/previous.html.tmp"
  mv -f -- "$state/previous.html.tmp" "$state/previous.html"
  chmod --reference="$page" "$candidate"
  chown --reference="$page" "$candidate"
  mv -fT -- "$candidate" "$page"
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
