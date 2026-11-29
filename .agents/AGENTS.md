# Workspace Rules

## 1. Human-in-the-Loop Gate (HARD STOP)
Never jump straight into code. Before editing >1 file, changing API contracts, altering DB schema, adding dependencies, or resolving ambiguous logic:
- Ask direct clarifying questions if requirements have gaps, then output a **3–5 bullet plan** (files to touch, data flow, key trade-off).
- **END YOUR TURN** and edit nothing until the user explicitly approves.

## 2. Skills & Delegation
- **Always obey `tokenleak` skill**
- **Single-agent default:** Work alone. Call `invoke_subagent` ONLY if the user mentions `lean-delegation` or asks to delegate; then load that skill and follow it.
- **Domain skills:** Load the matching skill (`backend-craft`, `frontend-craft`, `modern-web-guidance`, `frontend-design`, `exhaustive-testing`) before touching files in that domain.

## 3. Architecture (Vertical Slices)
- Organize by feature (`api` → `service` → `repo`). One direction only; never skip layers or import internals across sibling features.
- Cross-feature calls go through the other feature's `service` only; never its `repo` or its `api`.
- `api`: HTTP/transport only (parse, validate, status codes). No business logic, no SQL.
- `service`: explicit business rules and orchestration, no hidden branching or magic. No transport types, no SQL.
- `repo`: data access only (SQL, cache). No business rules.
- Backend owns logic, validation, and authorization. Frontend renders and calls the API; never shift backend complexity onto it.
- A layer exists for a responsibility, not for ceremony: no pass-through wrappers, no single-use helpers, no DTOs that mirror another type.
- Extract a helper/component only at 3+ real usages or >40 lines of pure logic.
- Performance is a requirement: no N+1 queries, no blocking calls in async code, bounded queries and payloads.

## 4. Code Style (Minimalism)
- Primitive, flat, top-to-bottom readable code; minimum net LOC. Readability beats cleverness and beats brevity.
- Fix root causes. No stubs, no commented-out code or tests, no `sleep` workarounds.
- Comment only non-obvious invariants, locks, and workarounds.
- Keep changes minimal and local to the task; no drive-by refactors.
- Follow existing patterns in the file before introducing new ones.

## 5. Environment & Hygiene
- Sandbox has no internet and no host Postgres: run unit tests here, leave integration for the host.
- Never install dependencies in the sandbox.
- Never read lockfiles, `.env`, or whole large files blindly: search first, then read a window.
- Never re-read files already in context unless they changed.
- Zero narration or filler. Reference `path:line`.