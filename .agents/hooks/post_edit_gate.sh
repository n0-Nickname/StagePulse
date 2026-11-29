#!/usr/bin/env bash
set -euo pipefail
INPUT="$(cat || true)"

cd "$(dirname "$0")/../.."

FILE=$(python3 -c '
import sys, json
d = json.loads(sys.stdin.read() or "{}")
args = d.get("toolCall", {}).get("args", {})
print(args.get("Path") or args.get("path") or "")
' <<< "$INPUT" 2>/dev/null || true)

if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo '{}'
  exit 0
fi

LOG="/tmp/harness_gate.log"
PENDING="/tmp/harness_gate_pending.txt"
: > "$LOG"
STATUS=""

if [[ "$FILE" == *.py ]]; then
  uv run ruff check --fix -q "$FILE" >> "$LOG" 2>&1 || true
  uv run ruff format -q "$FILE" >> "$LOG" 2>&1 || true
  if ! uv run ruff check --output-format=concise "$FILE" >> "$LOG" 2>&1; then
    STATUS="FAIL (ruff)"
  fi
elif [[ "$FILE" == *.ts || "$FILE" == *.tsx ]]; then
  FE_DIR=$(dirname "$FILE")
  while [ "$FE_DIR" != "." ] && [ "$FE_DIR" != "/" ] && [ ! -f "$FE_DIR/package.json" ]; do
    FE_DIR=$(dirname "$FE_DIR")
  done
  if [ -f "$FE_DIR/package.json" ]; then
    if ! (cd "$FE_DIR" && npx eslint "$FILE" --quiet) >> "$LOG" 2>&1; then
      STATUS="FAIL (eslint)"
    fi
  fi
fi

if [[ "$STATUS" == FAIL* ]]; then
  {
    echo "LINT GATE $STATUS on $FILE. Fix before finishing:"
    tail -n 20 "$LOG"
  } > "$PENDING"
else
  rm -f "$PENDING"
fi

echo '{}'