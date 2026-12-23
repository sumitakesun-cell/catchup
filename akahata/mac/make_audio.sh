#!/bin/bash
# 赤旗キャッチアップ：記事の読み上げ音声を作って、スプレッドシートの連携スクリプトへ送る
# Mac mini で毎日自動で動かします（install.sh が設定します）。手で動かすときは：
#   bash make_audio.sh
# 設定は ~/.akahata_audio.conf（install.sh が作ります）
#   API_URL=https://script.google.com/macros/s/……/exec   ← アプリに貼ったのと同じURL
#   DAYS=3      直近何日の未読を音声にするか
#   LIMIT=100   1回に作る最大の件数
#   RATE=190    話す速さ（1分あたりの語数。ふつうは175〜200）
#   VOICE=      声の名前（空なら、なめらかな日本語の声を自動で選ぶ）
set -u
CONF="${AKAHATA_AUDIO_CONF:-$HOME/.akahata_audio.conf}"
[ -f "$CONF" ] && . "$CONF"
API_URL="${API_URL:-}"
DAYS="${DAYS:-3}"
LIMIT="${LIMIT:-100}"
RATE="${RATE:-190}"
VOICE="${VOICE:-}"
SAY="${SAY_BIN:-say}"
AFCONVERT="${AFCONVERT_BIN:-afconvert}"
LOG="${AKAHATA_AUDIO_LOG:-$HOME/Library/Logs/akahata_audio.log}"

mkdir -p "$(dirname "$LOG")"
log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; echo "$*"; }

if [ -z "$API_URL" ]; then log "エラー：API_URL が設定されていません（$CONF）"; exit 1; fi

# なめらかな日本語の声を選ぶ（プレミアム → 拡張 → Kyoko → ほかの日本語の声）
pick_voice() {
  local list v
  list=$("$SAY" -v '?' 2>/dev/null | grep -E '[[:space:]]ja[_-]JP' | sed -E 's/[[:space:]]+ja[_-]JP.*$//')
  [ -z "$list" ] && return
  for pat in 'premium|プレミアム' 'enhanced|拡張' '^Kyoko'; do
    v=$(echo "$list" | grep -iE "$pat" | head -n 1)
    if [ -n "$v" ]; then echo "$v"; return; fi
  done
  echo "$list" | head -n 1
}
if [ -z "$VOICE" ]; then VOICE="$(pick_voice | head -n 1)"; fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/akahata_audio.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

sep='?'; case "$API_URL" in *\?*) sep='&';; esac
if ! curl -sSL --max-time 300 "${API_URL}${sep}action=audioTodo&days=${DAYS}&limit=${LIMIT}" -o "$WORK/todo.tsv"; then
  log "エラー：記事の一覧を受け取れませんでした"; exit 1
fi
if head -c 1 "$WORK/todo.tsv" | grep -q '[{<]'; then
  log "エラー：連携スクリプトの返事がおかしいです：$(head -c 200 "$WORK/todo.tsv")"; exit 1
fi

made=0; failed=0
log "はじめます（声：${VOICE:-標準} / 速さ：$RATE）"
while IFS="$(printf '\t')" read -r no text <&3 || [ -n "${no:-}" ]; do
  [ -z "${no:-}" ] && continue
  if ! [[ "$no" =~ ^[0-9A-Za-z_-]+$ ]]; then continue; fi
  # ¶ を段落の切れ目（空行）にもどすと、そこで少し間があく
  printf '%s\n' "${text:-}" | perl -pe 's/\xC2\xB6/\n\n/g' > "$WORK/t.txt"
  rm -f "$WORK/a.aiff" "$WORK/a.m4a"
  if [ -n "$VOICE" ]; then
    "$SAY" -v "$VOICE" -r "$RATE" -f "$WORK/t.txt" -o "$WORK/a.aiff" < /dev/null
  else
    "$SAY" -r "$RATE" -f "$WORK/t.txt" -o "$WORK/a.aiff" < /dev/null
  fi
  # 中身のない（0秒の）音声は送らない
  if [ "$(wc -c < "$WORK/a.aiff" 2>/dev/null || echo 0)" -lt 8000 ] || ! "$AFCONVERT" -f m4af -d aac -b 48000 "$WORK/a.aiff" "$WORK/a.m4a" < /dev/null || [ ! -s "$WORK/a.m4a" ]; then
    log "No.$no：音声を作れませんでした"; failed=$((failed + 1)); continue
  fi
  { printf '{"action":"putAudio","no":"%s","mime":"audio/mp4","data":"' "$no"; base64 < "$WORK/a.m4a" | tr -d '\n'; printf '"}'; } > "$WORK/body.json"
  res="$(curl -sSL --max-time 120 -H 'Content-Type: text/plain;charset=utf-8' --data-binary @"$WORK/body.json" "$API_URL" < /dev/null)"
  case "$res" in
    *'"ok":true'*) made=$((made + 1));;
    *) log "No.$no：送れませんでした：$(printf '%s' "$res" | head -c 200)"; failed=$((failed + 1));;
  esac
done 3< "$WORK/todo.tsv"
log "おわり：作った $made 件 / うまくいかなかった $failed 件"
