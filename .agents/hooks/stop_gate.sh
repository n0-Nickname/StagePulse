#!/usr/bin/env bash
set -euo pipefail
INPUT="$(cat || true)"

cd "$(dirname "$0")/../.."
LOG="/tmp/harness_stop_gate_${PPID}.log"
RETRY_FILE="/tmp/harness_stop_retries_${PPID}"
: > "$LOG"

# Run ONLY for coder/devops subagents; exit 0 immediately for the main orchestrator or other agents.
AGENT_ROLE=$(python3 -c '
import sys, json
d = json.loads(sys.stdin.read() or "{}")
is_sub = bool(d.get("isSubagent") or d.get("parentConversationId") or d.get("subagentName"))
role = (d.get("subagentName") or d.get("agentName") or d.get("agent") or "").lower()
if not is_sub:
    print("orchestrator")
elif role and role not in ("coder", "devops"):
    print("skip")
else:
    print("worker")
' <<< "$INPUT" 2>/dev/null || echo "orchestrator")

if [ "$AGENT_ROLE" != "worker" ]; then
  rm -f "$RETRY_FILE"
  echo '{}'
  exit 0
fi

# Max 3 auto-retries per subagent process
RETRIES=$(cat "$RETRY_FILE" 2>/dev/null || echo 0)
if [ "$RETRIES" -ge 3 ]; then
  rm -f "$RETRY_FILE"
  echo '{}'
  exit 0
fi

fail_stop() {
  echo $((RETRIES + 1)) > "$RETRY_FILE"
  local TITLE="$1"
  local BODY="$2"
  python3 -c '
import sys, json
msg = f"STOP BLOCKED (attempt {sys.argv[2]}/3) — {sys.argv[1]}:\n{sys.stdin.read()}"
print(json.dumps({"decision": "continue", "reason": msg}))
' "$TITLE" "$((RETRIES + 1))" <<< "$BODY"
  exit 0
}

CHANGED_FILES=$(git diff --name-only --diff-filter=ACMRTUXB HEAD 2>/dev/null || git diff --name-only --diff-filter=ACMRTUXB 2>/dev/null || true)

# 1. Python checks (strictly if .py files changed in git diff --name-only)
PY_FILES=$(printf '%s\n' "$CHANGED_FILES" | grep '\.py$' || true)
if [ -n "$PY_FILES" ]; then
  if ! printf '%s\n' "$PY_FILES" | xargs uv run ruff check --output-format=concise >> "$LOG" 2>&1; then
    fail_stop "ruff errors remain" "$(head -n 20 "$LOG")"
  fi

  if ! uv run pyrefly check >> "$LOG" 2>&1; then
    fail_stop "pyrefly type errors remain" "$(head -n 20 "$LOG")"
  fi

  if python3 -c "import socket; s=socket.create_connection(('127.0.0.1', 5432), 0.5); s.close()" 2>/dev/null; then
    PYTEST_CMD=(timeout -k 3 30s uv run pytest -q -x --tb=short)
  else
    PYTEST_CMD=(timeout -k 3 30s uv run pytest tests/unit/ -q -x --tb=short)
  fi

  if ! "${PYTEST_CMD[@]}" >> "$LOG" 2>&1; then
    fail_stop "pytest failed or timed out" "$(tail -n 25 "$LOG")"
  fi
fi

# 2. Frontend checks (strictly if .ts/.tsx files changed in git diff --name-only)
CHANGED_FE=$(printf '%s\n' "$CHANGED_FILES" | grep -E '\.(ts|tsx)$' | head -n 1 || true)
if [ -n "$CHANGED_FE" ]; then
  FE_DIR=$(dirname "$CHANGED_FE")
  while [ "$FE_DIR" != "." ] && [ "$FE_DIR" != "/" ] && [ ! -f "$FE_DIR/package.json" ]; do
    FE_DIR=$(dirname "$FE_DIR")
  done

  if [ -f "$FE_DIR/package.json" ]; then
    if [ -f "$FE_DIR/scripts/lint_design.mjs" ]; then
      if ! (cd "$FE_DIR" && node scripts/lint_design.mjs) >> "$LOG" 2>&1; then
        fail_stop "design lint violations remain" "$(head -n 20 "$LOG")"
      fi
    fi

    if ! (cd "$FE_DIR" && npx tsc --noEmit --pretty false) >> "$LOG" 2>&1; then
      fail_stop "tsc type errors remain" "$(head -n 20 "$LOG")"
    fi

    if ! (cd "$FE_DIR" && timeout -k 3 30s npx vitest run --reporter=dot) >> "$LOG" 2>&1; then
      fail_stop "vitest failed or timed out" "$(tail -n 25 "$LOG")"
    fi
  fi
fi

rm -f "$RETRY_FILE"
echo '{}'
