---
name: backend-craft
description: Production Python 3.14+ engineering standards (FastAPI, async SQLAlchemy/asyncpg, Redis) for vertical slices. Load before creating or editing any file in backend/ or src/.
---

# Backend Craft

## 1. Layout, Shared Core & Layer Contracts
- **Shared infrastructure lives in `src/core/`** (`db.py`, `redis.py`, `errors.py`, `settings.py`). Never duplicate DB engines, Redis clients, base exceptions, or config loaders inside `src/features/`.
- **Vertical slices (`src/features/<feature>/`):** 1 flat file per layer (`api.py`, `service.py`, `repo.py`, `schemas.py`, plus `models.py` for table declarations/migrations only). Split a layer file into a subpackage ONLY when it exceeds **400 LOC**. Every directory under `src/` (including `src/features/<feature>/`) MUST contain an `__init__.py`.
- **`api.py` (FastAPI routers):**
  - Authenticate identity (`current_user`), parse input, declare boolean query params via `Annotated[bool, Query()] = False`, call `service`, and return schema or status code.
  - **Forbidden:** SQL queries, session lifecycle (`commit`/`rollback`), business `if/else` rules, or resource authorization checks.
- **`service.py` (Business rules, authorization & orchestration):**
  - Receives `AsyncSession` / `Redis` only if the function uses it directly or passes it to `repo` (never add unused parameters — ruff `ARG001`), plus primitives/schemas (use keyword-only `*` arguments for boolean flags). Returns primitives, tuples, `RowMapping`, or schemas.
  - Owns resource-level authorization (ownership, roles, permissions), transaction boundaries, and cross-feature orchestration (always via the target feature's `service.py`).
  - A thin `service` function forwarding to its own `repo` is allowed **ONLY** to expose a cross-feature read.
  - **Forbidden:** Web/transport types (`Request`, `Response`) or direct DB/Redis queries.
- **`repo.py` (Data access: PostgreSQL & Redis):**
  - Receives `AsyncSession` / `Redis` only in functions that execute queries, plus primitives. Returns scalars (`int | None`, `bool`) or raw row mappings (`RowMapping` / `Sequence[RowMapping]`).
  - **Forbidden:** Business branching, domain exceptions, `session.commit()`, ORM entity hydration, or calling other repos.
- **`schemas.py` (Pydantic v2):**
  - Define request/response models only where external contracts differ. Never create mirror DTOs between `repo` → `service` → `api`; use `@dataclass(slots=True)` only for multi-step in-memory state.
  - **Strict types & bounded payloads:** Zero `typing.Any` (use strict Pydantic fields, `pydantic.JsonValue`, or `object`). Every string/list field MUST specify `max_length`, and every pagination limit MUST be bounded (`limit: Annotated[int, Field(ge=1, le=100)]`).
- **Zero defensive clutter:** Never write `if x is None:` or type checks for invariants already guaranteed by type hints, Pydantic validation, or DB constraints.

---

## 2. PostgreSQL, SQLAlchemy 2.0 & `asyncpg`

### Pure Raw SQL (`text`) Discipline
- **ORM models are for schema definition and Alembic migrations only.** All runtime reads and writes in `repo.py` use raw SQL (`text(...)` + CTEs).
- **Minimal `RETURNING` & extraction:** Never write `RETURNING *` or `SELECT *`. Select/return only vital columns and extract via `.scalar_one_or_none()`, `.mappings().one_or_none()`, or `.mappings().all()`:
  ```python
  res = await session.execute(
      text("""
          UPDATE bookings
          SET status = 'cancelled', updated_at = statement_timestamp()
          WHERE id = CAST(:booking_id AS uuid) AND status = 'confirmed'
          RETURNING trip_id, seats_count
      """),
      {"booking_id": booking_id},
  )
  row = res.mappings().one_or_none()
  ```

### Session Lifecycle & Atomicity
- **1 `AsyncSession` per entrypoint:** Injected via `Depends` in FastAPI (never commit inside `yield` dependency teardown).
- **Explicit commit convention:** Functions intended for cross-feature calls NEVER call `session.commit()`. Only the entrypoint `service` function (called by `api.py`) commits. If the same logic is both reusable cross-feature and exposed as an endpoint, wrap it in a 3-line entrypoint `service` function that owns the transaction and calls `await session.commit()`. `repo.py` never commits.

### Driver Specifics, Safety & Performance
- **Explicit `asyncpg` casts:** Always cast typed/nullable bind params and arrays in raw SQL (`CAST(:user_id AS uuid)`, `CAST(:note AS text)`, `WHERE id = ANY(CAST(:ids AS bigint[]))`).
- **Timestamps:** Use `statement_timestamp()` (reflects current statement execution time inside a multi-statement transaction, unlike transaction-fixed `now()`). Always use timezone-aware `UTC` `datetime`.
- **SQL injection safety:** Always use bind parameters (`:param`) — never f-strings for values. Dynamic `ORDER BY` columns or sort directions must map through an explicit Python whitelist dict.
- **Bounded queries & indexes:** Every list query MUST enforce `LIMIT`. Use keyset/cursor pagination (`WHERE id < :cursor ORDER BY id DESC LIMIT :limit`) instead of large `OFFSET`s. Name the backing index in your HITL plan or final response for every new query predicate (verify `EXPLAIN` on the host, since the sandbox has no Postgres).
- **Single-statement bulk writes:** Never run per-row `await session.execute(...)` inside a loop. Use PostgreSQL `UNNEST` for bulk inserts/upserts in 1 roundtrip:
  ```python
  await session.execute(
      text("""
          INSERT INTO seat_holds (trip_id, seat_no, user_id)
          SELECT CAST(:trip_id AS bigint), s, CAST(:user_id AS bigint)
          FROM unnest(CAST(:seats AS int[])) AS s
          ON CONFLICT (trip_id, seat_no) DO NOTHING
          RETURNING seat_no
      """),
      {"trip_id": trip_id, "user_id": user_id, "seats": seats},
  )
  ```
- **Locks & constraint races:**
  - Use `SELECT ... FOR UPDATE` (`SKIP LOCKED` for queues) or `INSERT ... ON CONFLICT ... DO NOTHING RETURNING id` so `repo` returns `None`/`bool` and `service` raises the domain error.
  - If catching `IntegrityError` inside an active transaction, wrap the statement in `async with session.begin_nested():` (savepoint) so PostgreSQL doesn't abort the outer transaction.

---

## 3. Redis Atomic Patterns & DB Consistency
- **DB/Redis ordering:** Redis writes derived from DB state MUST execute *after* `await session.commit()` (or be idempotent and strictly TTL-bounded) so a rolled-back transaction never leaves stale truth in cache.
- **Never do `GET` → Python `if` → `SET`** for locks, rate limits, quotas, or holds (TOCTOU race).
- **Mandatory TTL:** Every transient/cache/lock key MUST set an expiration (`ex=...` / `px=...`).
- **Atomic ops & Lua:** Use `await redis.set(key, token, nx=True, ex=30)` for locks. Pre-register Lua scripts via `script = redis.register_script(LUA_SRC)` (`EVALSHA`) instead of sending raw `eval()` strings on every call.
- **Pipelining:** Batch independent Redis reads/writes in `async with redis.pipeline(transaction=False) as pipe:` to pay 1 RTT.

---

## 4. Async Execution, Concurrency & HTTP Clients
- **Zero blocking I/O on event loop:** Never run sync HTTP (`urllib`), sync DB drivers (`psycopg2`), heavy file I/O, password hashing (`argon2`), or PDF/image processing in `async def` (offload via `await asyncio.to_thread(fn, *args)`). Ruff enforces banned APIs (`requests`, `time.sleep`, `fastapi.HTTPException`) via `ruff check` in `./hooks/stop_gate.sh`.
- **Bounded parallelism & session isolation:**
  - Never run unbounded `asyncio.gather(*items)`. Cap with `asyncio.Semaphore(N)` inside `asyncio.TaskGroup`.
  - **Never share a single `AsyncSession` across concurrent tasks** — SQLAlchemy async sessions are not safe for concurrent coroutines. Batch into 1 SQL query or open a dedicated session per task from `async_sessionmaker`.
- **External HTTP:** Reuse a single shared `httpx.AsyncClient` from `src/core/` with explicit `httpx.Timeout(connect=3.0, read=10.0, write=5.0, pool=5.0)` — never make HTTP calls without a timeout.

---

## 5. Error Handling (Zero-Boilerplate)
- Base `DomainError` in `src/core/errors.py` defines `status_code` and user-facing `message`, overridden directly in subclasses:
  ```python
  class DomainError(Exception):
      status_code: int = 400
      message: str = "Bad request"

  class SeatUnavailableError(DomainError):
      status_code = 409
      message = "Selected seat is no longer available"
  ```
- Raise `DomainError` subclasses in `service.py` with safe, user-facing strings (no SQL, internal IDs, or stack traces).
- Register **one** global handler in FastAPI (`@app.exception_handler(DomainError)`) reading `exc.status_code` and `exc.message`.
- Catch unhandled `Exception` at the outermost boundary: log full context via `logger.exception(...)` and return a generic `500` (`"Internal server error"`) without tracebacks.