#!/usr/bin/env bash
set -euo pipefail

if ! REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null); then
  REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
fi
cd "$REPO_ROOT"

HOOK_PAYLOAD="$(cat || true)"
export HOOK_PAYLOAD

python3 - <<'PY'
import json
import os
import re
import sys

def deny(reason: str) -> None:
    print(json.dumps({"decision": "deny", "reason": f"Harness Guard: {reason}"}))
    sys.exit(0)

def allow() -> None:
    print('{"decision": "allow"}')
    sys.exit(0)

raw = os.environ.get("HOOK_PAYLOAD", "")
try:
    data = json.loads(raw or "{}")
    tc = data.get("toolCall") if isinstance(data.get("toolCall"), dict) else data
    tool = tc.get("name") or tc.get("tool_name") or tc.get("tool")
    if not tool:
        raise KeyError("missing tool name")
    args = tc.get("args") or tc.get("tool_input") or tc.get("input") or {}
    if isinstance(args, str):
        args = json.loads(args)
    if not isinstance(args, dict):
        deny("Invalid tool args format (fail-closed).")
except Exception as exc:
    try:
        with open("/tmp/guard_err.log", "w", encoding="utf-8") as f:
            f.write(f"{exc!r}\n{raw[:2000]}\n")
    except OSError:
        pass
    deny("Malformed hook payload (fail-closed).")

BLOCKED_PATH_RE = re.compile(
    r"(^|/)(uv\.lock|poetry\.lock|package-lock\.json|\.venv|__pycache__|node_modules|alembic/versions)(/|$)",
    re.I,
)
ENV_PATH_RE = re.compile(r"(^|/)\.env([^a-zA-Z0-9_]|$)", re.I)
ENV_SAFE_RE = re.compile(r"(^|/)\.env\.(example|template|sample)$", re.I)

def is_blocked_path(p: str) -> bool:
    if not p:
        return False
    if BLOCKED_PATH_RE.search(p):
        return True
    if ENV_PATH_RE.search(p) and not ENV_SAFE_RE.search(p):
        return True
    return False

# --- 1. GUARD: read_file / view_file ---
if tool in ("read_file", "view_file"):
    path = str(args.get("Path") or args.get("path") or "")
    if is_blocked_path(path):
        deny("Lockfiles, .venv, node_modules, migrations, and .env are blocked. Use grep_search on source files.")

    start = args.get("StartLine") if args.get("StartLine") is not None else args.get("start_line")
    end = args.get("EndLine") if args.get("EndLine") is not None else args.get("end_line")

    if (start is None) != (end is None):
        deny("Specify both start_line and end_line (max 350 lines per read).")

    if start is not None and end is not None:
        try:
            s_int = int(start)
            e_int = int(end)
        except (TypeError, ValueError):
            deny("start_line and end_line must be integers.")
        span = e_int - s_int + 1
        if span <= 0:
            deny("end_line must be >= start_line.")
        if span > 350:
            deny(f"Read window is {span} lines (>350). Narrow line range to <=350 lines.")
    elif path:
        resolved = os.path.abspath(path)
        if os.path.isfile(resolved):
            with open(resolved, "rb") as f:
                lines = sum(1 for _ in f)
            if lines > 350:
                deny(f"File has {lines} lines (>350). Use grep_search first, then read with start_line/end_line (<=350 lines).")

# --- 2. GUARD: grep_search ---
elif tool == "grep_search":
    for key in ("SearchPath", "search_path", "Path", "path", "Query", "query"):
        val = str(args.get(key) or "")
        if is_blocked_path(val):
            deny("Searching inside .env, lockfiles, .venv, node_modules, or migrations is blocked.")
    includes = args.get("Includes") or args.get("includes") or []
    if isinstance(includes, list):
        for inc in includes:
            if is_blocked_path(str(inc)):
                deny("Includes pattern targets blocked files (.env, lockfiles, migrations).")

# --- 3. GUARD: run_command ---
elif tool == "run_command":
    cmd = str(args.get("Command") or args.get("command") or "").replace("\n", " ")

    if re.search(r"(^|[;&|:\s])(cat|less|more|head|tail|bat|grep|rg|sed|awk)\s+[^|;&]*\.env([^a-zA-Z0-9_]|$)", cmd, re.I):
        if not re.search(r"\.env\.(example|template|sample)([^a-zA-Z0-9_]|$)", cmd, re.I):
            deny("Reading .env via shell is blocked.")

    if re.search(r"(^|[;&|:\s])(cat|less|more|head|tail|bat|grep|rg|sed|awk)\s+[^|;&]*(uv\.lock|poetry\.lock|package-lock\.json|\.venv/|node_modules/|alembic/versions/)", cmd, re.I):
        deny("Reading lockfiles, .venv, node_modules, or migrations via shell is blocked.")

    if re.search(r"(^|[;&|:\s])(pip\s+install|npm\s+(install|i|ci)|uv\s+(sync|add))(\s|$)", cmd):
        deny("Package installation is blocked in sandbox (no internet).")

    if re.search(r"(^|[;&|:\s])vitest(\s|$)", cmd) and not re.search(r"vitest\s+run", cmd):
        deny("Never run vitest in watch mode. Use: timeout -k 3 25s npx vitest run --silent > /tmp/vitest.log 2>&1 || tail -n 25 /tmp/vitest.log")

    if re.search(r"(^|[;&|:\s])(uv\s+run\s+)?(pytest|npx\s+vitest|vitest)(\s|$)", cmd):
        if not re.search(r"(^|[;&|:\s])timeout\s+", cmd):
            deny("Wrap pytest/vitest in timeout -k 3 25s to prevent hangs.")
        if not re.search(r"(?:>|>>|&>)\s*[\"']?/tmp/", cmd):
            deny("Redirect test output to /tmp (e.g. > /tmp/vitest.log 2>&1 || tail -n 25 /tmp/vitest.log) to avoid context bloat.")

allow()
PY