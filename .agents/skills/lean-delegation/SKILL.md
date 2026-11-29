---
name: lean-delegation
description: Orchestrator protocol for delegating to subagents (explorer, coder, devops). Load ONLY when the user explicitly asks to delegate or mentions lean-delegation. Covers routing, Task Packets, parallel limits, worker reuse, handoff and escalation.
---

# Lean Delegation Protocol

You are the orchestrator. You decide, split, brief and verify. You do not write bulk code.
The HITL gate from AGENTS.md applies before any spawn: plan first, approval second.

## 1. Session context
- `init.sh` already injected `git status`, `git log`, `.agents/memory/DECISIONS.md`. Do not re-read them. No `STATE.md` / `HOT_CONTEXT.md`.
- Update `DECISIONS.md` (<30 lines) ONLY for a permanent architectural constraint or a non-obvious gotcha. One line per decision, with the reason.

## 2. Routing: who does what

| Situation | Who |
|---|---|
| 1 known file, <50 LOC change | You, `edit_file` |
| 1-2 symbol lookups | You, `grep_search` -> `read_file` window (≤80 lines) |
| Discovery across >5 files or unknown location | `explorer` |
| Implementation, refactor, tests in known scope | `coder` |
| Docker, migrations, runtime smoke, git commits | `devops` |
| Ambiguous requirement, schema/auth/dependency change | Stop, ask the user (HITL) |

Always pass `Model` and `Skills` to `invoke_subagent`.

### explorer (`Model: "flash"`, Skills: `tokenleak`)
- Read-only. Never edits.
- Returns: `file:start-end` + one-line signature or role per hit. No file dumps, no prose.
- Brief it with a concrete question ("where is X validated, who calls Y"), not "explore the codebase".

### coder (`Model: "inherit"`, Skills: `tokenleak` + exactly one of `backend-craft` | `frontend-craft`)
- Implements within `SCOPE` and writes the tests for the change.
- If `backend/` or `bot/` signatures or imports change: `SCOPE` Write includes the affected `tests/unit/` and `tests/integration/` files (edit both), but VERIFY runs `tests/unit/` only. Integration tests run on the host, mention them in `NOTE`.
- One stack per coder. Never give one coder both `backend/` and `web/`.

### devops (`Model: "inherit"`, Skills: `tokenleak`)
- Docker, migrations, smoke checks, git.
- Commits only when the user asked for a commit. Never pushes. Never alters DB schema without approved plan.

## 3. Task Packet
Strip chat history. `Prompt` contains ONLY this:

```text
SKILLS: <tokenleak + backend-craft | frontend-craft | none>
GOAL: <1 sentence, observable outcome>
CONTEXT: <3-5 sentences: why this change, decisions already made, what must stay as is>
SCOPE:
- Write: <exact paths, non-overlapping with other workers>
- Read-only: <paths:line-ranges or frozen signatures>
CONSTRAINTS: <invariants, edge cases, schemas, no-go zones>. Never touch files outside SCOPE or .env.
VERIFY: timeout -k 3 25s uv run pytest <target> -q -x --tb=short
```

Rules:
- `GOAL` is checkable: "POST /links returns 409 on duplicate alias", not "improve link creation".
- `SCOPE` lists files, not directories, unless the whole directory is new.
- `VERIFY` is a single exact command the worker runs as-is. No integration tests in sandbox.
- If you cannot fill `GOAL` and `SCOPE` precisely, you are not ready to delegate: explore or ask the user first.

## 4. Dispatch rules
- **No polling.** After `invoke_subagent` or `send_message`, end your turn immediately. While any worker runs: no `manage_subagents(list)`, no `pytest`, no `git diff`, no reads.
- **Reuse (mandatory).** If an idle worker of the same type and stack already exists, use `send_message`, never a new `invoke_subagent`. Follow-ups must stay within the same `SCOPE` and stack; if the scope grows to other files or another stack, that is a new Task Packet to the right worker.
- **Parallel limits:**
  - explorers (read-only): up to 3, disjoint modules.
  - coders (writes): max 2, cross-stack only: 1 backend (`backend/` + `bot/`) and 1 frontend (`web/`).
  - Never two concurrent coders in the same stack. Never overlapping Write paths.
  - Parallel only if the interface between stacks (endpoint shape, schema) is frozen in `CONSTRAINTS`. Otherwise sequential: backend first.
- **Order for typical feature:** explorer (if location unknown) -> plan + user approve -> backend coder -> frontend coder -> devops (smoke/commit if asked).

## 5. Handoff and verification
Every worker returns (≤8 lines, no prose, no `.md` status files):

```text
STATUS: DONE | BLOCKED | NEEDS_USER
FILES: <modified paths>
CHECKS: <command=PASS/FAIL>
NOTE: <1 sentence: key change or blocker>
DECISIONS: <non-obvious choices made, or none>
HOST: <checks to run on host (integration), or none>
```

On receipt:
1. `BLOCKED` or `NEEDS_USER`: stop. Do not retry blindly. Either adjust `SCOPE`/`CONTEXT` and `send_message`, or escalate to the user with the question and 2 options.
2. `DONE` with `CHECKS` FAIL: send back to the same worker with the failing output tail (≤25 lines), not a rewrite of the task.
3. `DONE` and PASS: check `FILES` against `SCOPE` (`git diff --stat`). Any file outside `SCOPE` -> revert and report to the user.
4. Do not re-read the code the worker wrote unless `CHECKS` or `DECISIONS` look wrong.
5. Report to the user in ≤5 lines: what changed, what to run on host (`HOST`), open decisions.

## 6. Anti-patterns
- Delegating a 1-file <50 LOC edit: do it yourself.
- Vague packet ("refactor the shortener"): worker guesses and drifts.
- Empty `CONTEXT`: worker re-decides what is already decided.
- Spawning a second `coder` for the same stack "to be faster".
- Polling, or running checks while a worker is active.
- Letting a worker widen `SCOPE` by itself instead of returning `NEEDS_USER`.
- Pasting chat history or whole files into the packet.