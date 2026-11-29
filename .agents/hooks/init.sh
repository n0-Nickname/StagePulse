#!/usr/bin/env bash
set -euo pipefail
cat > /dev/null || true

cd "$(dirname "$0")/../.."
mkdir -p .agents/memory
touch .agents/memory/DECISIONS.md
rm -f /tmp/harness_gate_pending.txt /tmp/harness_stop_retries

python3 -c '
import json, subprocess

def sh(cmd):
    return subprocess.run(cmd, shell=True, text=True, capture_output=True).stdout.strip()

with open(".agents/memory/DECISIONS.md") as f:
    decisions = f.read().strip() or "(none)"

snapshot = f"""PROJECT HARNESS ACTIVE.
## Branch & Dirty Files
{sh("git status -s") or "clean"}
## Recent Commits
{sh("git log -n 5 --oneline") or "none"}
## Architectural Invariants (DECISIONS.md)
{decisions}"""[:3000]

print(json.dumps({"injectSteps": [{"systemMessage": {"systemMessage": snapshot}}]}))
'