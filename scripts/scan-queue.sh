#!/usr/bin/env bash
# Scans a list of videos one after another, whole length, one at a time at 1x:
#   bash scripts/scan-queue.sh <file with one link per line> [pause seconds between videos]
# Each video gets its own log in logs/. A stopgap until the M2 queue exists.
set -u
cd "$(dirname "$0")/.."
list="$1"; pause="${2:-180}"
n=0
while IFS= read -r link || [ -n "$link" ]; do
  link="$(echo "$link" | tr -d '\r' | xargs)"
  [ -z "$link" ] && continue
  n=$((n + 1))
  log="logs/scan-$(date +%Y%m%d-%H%M)-$n.log"
  echo "[queue] $(date +%H:%M) starting video $n: $link -> $log"
  rm -f node_modules/.vite/lock/*.json
  env -u ELECTRON_RUN_AS_NODE LM_PHASE0=scan LM_LOOPBACK=frame LM_AUTO=1 LM_VIDEO="$link" LM_END=0 \
    timeout 50000 npm run dev > "$log" 2>&1 < /dev/null
  if grep -q '"kind":"scan-result"' "$log"; then
    echo "[queue] $(date +%H:%M) finished video $n: $(grep -o '"note":"[^"]*"' "$log" | head -1) $(grep '"kind":"scan-result"' "$log" | grep -o '"analysedSec":[0-9.]*')"
  else
    echo "[queue] $(date +%H:%M) video $n ended WITHOUT a result (crash or timeout); see $log"
  fi
  sleep "$pause"
done < "$list"
echo "[queue] $(date +%H:%M) all done, $n videos"
