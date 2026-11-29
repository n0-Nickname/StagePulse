---
name: tokenleak
description: Token-efficient rules for subagents: bounded reads, bounded logs, diff-first edits, compact handoff. Use on any coding, debugging, testing, git or exploration task.
license: MIT
---

# Tokenleak

Every tool output is re-paid on each turn. Pull in only what the next decision needs. Correctness first: never skip verification to save tokens.

## 1. Reads
- Locate first: `grep_search` for symbols, then `read_file` only the target window (±30 lines). Whole file only if ≤350 lines.
- Compute, don't read: counts, JSON/CSV lookups, log filtering → one-liner (`jq`, `python3 -c`, `grep -c`) printing only the answer.
- Never scan lockfiles, `node_modules/`, `dist/`, `.venv/`, `__pycache__/`, generated migrations, `.env`.
- Never re-read files already read or edited this session.
- Batch independent read-only calls in one turn.

## 2. Shell
- Quiet flags: `pytest -q -x --tb=short`, `vitest run --reporter=dot`, `ruff check --output-format=concise`, `git status -s`, `git diff --stat`, `git log --oneline -n 15`.
- Output >40 lines → log file, never re-run just to see more:
  ```bash
  L=/tmp/cmd.log; timeout -k 3 25s <cmd> > "$L" 2>&1; echo "exit=$?"; tail -n 25 "$L"
  ```
  Then `grep -n -m 20 -E 'error|FAIL|Traceback' "$L"` or `sed -n 'A,Bp' "$L"`.
- Iterate on one failing test; run the full suite once at the end.

## 3. Edits & Output
- `edit_file` for existing files; no full rewrites for small changes.
- Comment only non-obvious invariants and workarounds.
- No narration, no pasting code or diffs already on disk.

## 4. Handoff (≤4 lines, no .md status files; unless agent defines its own)
```text
STATUS: DONE | BLOCKED | NEEDS_USER
FILES: <modified paths>
CHECKS: <command=PASS/FAIL>
NOTE: <1 sentence or 2 user options>
```