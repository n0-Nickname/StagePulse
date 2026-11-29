---
name: testing
description: Strict 100% line and branch coverage protocol for modified modules across unit, integration, and e2e layers without duplicate tests or mock bloat. Load before writing or editing tests, features, or bugfixes.
---

# Testing & 100% Coverage Protocol

Target **100% line and branch coverage** across the combined test suite (`unit` + `integration` + `e2e`) for all modified modules.

## 1. Core Rules & Anti-Bloat
- **Test each path once at its lowest realistic boundary:** Count coverage across all suites combined. If `integration` or `e2e` already exercises a path, do NOT write a duplicate mocked `unit` test for it.
- **No `# pragma: no cover`:** Coverage exclusions are forbidden. An unreachable branch means dead code — delete the branch from production code instead of hiding or mocking it.
- **Never weaken or delete a failing test** to make the suite pass; fix the root cause in production code. Update existing assertions ONLY when the task explicitly changed the specification, and call out that spec change in your final summary.
- **No tautological tests:** Never assert only `mock.assert_called_once()` or test Pydantic field declarations. Assert concrete return values, HTTP/bot payloads, or persisted DB/Redis state.
- **Zero `sleep()` in tests:** Never use `time.sleep()` or `asyncio.sleep()` for timing/retries; use deterministic timestamps, `asyncio.Event`/`Barrier`, or Redis/DB state checks.

## 2. Layer Placement & Isolation
- **Unit (`tests/unit/`):**
  - Pure logic, parsers, validators, authorization branches, and `service.py` orchestration (`@pytest.mark.parametrize` for edge cases, invalid inputs, and `pytest.raises(DomainError)`).
  - **Mocking rule:** Bare `Mock()` / `MagicMock()` are forbidden. Patch `repo` functions (`AsyncMock(spec=repo.fn, return_value=...)`) **ONLY** in `tests/unit/` when testing `service.py` orchestration — never mock `AsyncSession.execute()` internals. Mock external HTTP via `httpx.MockTransport` or `respx`.
- **Integration (`tests/integration/`):**
  - Raw SQL queries (`repo.py`), `asyncpg` casts, `UNNEST` batches, DB constraints (`ON CONFLICT`, FKs), transactions/savepoints, and Redis Lua/atomic ops against **real test PostgreSQL and Redis** (never SQLite or mocked DBs).
  - **Isolation:** Use a fresh schema/DB per test session + `TRUNCATE ... RESTART IDENTITY CASCADE` between tests — NOT transaction rollback, because entrypoint `service` functions call `session.commit()`.
  - **Concurrency tests:** Write `asyncio.gather` race tests ONLY for shared-state locking (`FOR UPDATE`, seat holds, quotas, balances). Synchronize start with `asyncio.Barrier` / `asyncio.Event` and repeat N times (or assert aggregate invariants like `sum(held) <= capacity`) so tests never flake on scheduling order.
- **E2E (`tests/e2e/`):**
  - Thin vertical-slice smoke tests verifying routing, auth (`401`/`403`), `DomainError` HTTP status mapping, response schema, and DB side effects.
  - Wrap FastAPI app in `asgi_lifespan.LifespanManager` before passing to `httpx.AsyncClient(transport=ASGITransport(app=app))` so startup/shutdown hooks and DB/Redis pools initialize properly.
- **Frontend (`vitest`):** See `frontend-craft` for component and API-mock testing conventions.

## 3. Execution Workflow (Sandbox vs Host)
1. **Bugfixes (TDD):** Write a failing test reproducing the exact bug first, verify it fails for the expected reason, then implement the fix.
2. **Sandbox execution (no Postgres/Redis):**
   - Write all required `unit`, `integration`, and `e2e` tests, then run unit tests in the sandbox:
     ```bash
     timeout -k 3 25s uv run pytest tests/unit/ --cov=<modified_pkg> --cov-branch --cov-report=term-missing:skip-covered -q -x --tb=short
     ```
   - Never mock Postgres/Redis inside `tests/integration/` just to make them run in the sandbox.
   - Because integration/e2e cannot run here, treat overall coverage in the sandbox as **UNVERIFIED** and report explicitly: `Coverage: unit X%, integration/e2e pending host`.
3. **Host verification:** Close any remaining SQL/endpoint branches on the host against real Postgres/Redis until uncovered lines and branches = `0`:
   ```bash
   uv run pytest --cov=<modified_pkg> --cov-branch --cov-report=term-missing:skip-covered -q -x --tb=short
   ```