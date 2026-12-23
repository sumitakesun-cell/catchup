#!/bin/bash
# 赤旗キャッチアップの音声づくりを、この Mac で毎日自動で動くように設定します（1回だけ）
#   bash install.sh "https://script.google.com/macros/s/……/exec"
# もう一度実行すると、設定をやり直します。やめるときは：bash install.sh --uninstall
set -eu
LABEL="com.akahata-catchup.audio"
DIR="$HOME/Library/Application Support/akahata_audio"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
CONF="$HOME/.akahata_audio.conf"
HERE="$(cd "$(dirname "$0")" && pwd)"

if [ "${1:-}" = "--uninstall" ]; then
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"
  echo "自動で動かすのをやめました（設定ファイル $CONF は残しています）"
  exit 0
fi

URL="${1:-}"
if [ -z "$URL" ] && [ -f "$CONF" ]; then URL="$(sed -n 's/^API_URL=//p' "$CONF" | tr -d '"')"; fi
case "$URL" in
  https://script.google.com/*|https://script.googleusercontent.com/*) ;;
  *) echo "連携URL（https://script.google.com/…/exec）を付けて実行してください"; exit 1;;
esac

mkdir -p "$DIR" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cp "$HERE/make_audio.sh" "$DIR/make_audio.sh"
chmod +x "$DIR/make_audio.sh"
if [ -f "$CONF" ]; then
  # API_URL だけ書きかえて、ほかの設定（DAYS など）は残す
  grep -v '^API_URL=' "$CONF" > "$CONF.tmp" || true
  { echo "API_URL=\"$URL\""; cat "$CONF.tmp"; } > "$CONF"; rm -f "$CONF.tmp"
else
  cat > "$CONF" <<CONFEOF
API_URL="$URL"
DAYS=3
LIMIT=100
RATE=190
VOICE=
CONFEOF
fi
chmod 600 "$CONF"

# 毎日 5:00 と 17:00 に動かす（Mac が眠っていたら、起きたときに動きます）
cat > "$PLIST" <<PLISTEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$DIR/make_audio.sh</string></array>
  <key>StartCalendarInterval</key>
  <array>
    <dict><key>Hour</key><integer>5</integer><key>Minute</key><integer>0</integer></dict>
    <dict><key>Hour</key><integer>17</integer><key>Minute</key><integer>0</integer></dict>
  </array>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/akahata_audio.out.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/akahata_audio.out.log</string>
</dict>
</plist>
PLISTEOF
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "設定しました。毎日 5:00 と 17:00 に音声を作ります。"
echo "いますぐ1回動かすには： launchctl kickstart gui/$(id -u)/$LABEL"
echo "記録： $HOME/Library/Logs/akahata_audio.log"
