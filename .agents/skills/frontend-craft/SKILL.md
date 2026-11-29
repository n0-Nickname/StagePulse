---
name: frontend-craft
description: Technical React, Vite, TypeScript, Tailwind CSS, and Vitest standards for vertical slices. Enforces ID-only API interactions, local state assembly, flat components, and behavior-focused tests. Load before creating or editing any file in frontend/ or web/.
---

# Frontend Craft

## 1. Vertical Slice Layout & Component Hygiene
- **Shared infrastructure lives in `src/shared/`** (`api.ts` typed fetch wrapper, `ui/` primitives, `utils.ts`). Never duplicate `fetch` wrappers, auth headers, or error parsers inside features.
- **`src/shared/ui/` rule:** Contains ONLY components with **3+ real usages** across features. Never create UI primitives speculatively.
- **Vertical slices (`src/features/<feature>/`):** Keep feature code flat (`api.ts`, `types.ts`, feature components/pages). Split a file ONLY when it exceeds **400 LOC**.
- **Flat JSX & extraction threshold:** Keep component trees shallow. Extract a reusable component ONLY when duplicated in **3+ places** or isolating **>40 lines** of UI/state logic — never create single-use wrapper components.
- **No premature memoization:** Do not wrap cheap expressions or event handlers in `useMemo` / `useCallback`.

---

## 2. Minimal API Contract & Local State Assembly (CRITICAL)
- **ID-only API calls:** Trigger actions (`cancelBooking(id)`, `deleteTrip(id)`, `boardPassenger(id)`) strictly by ID. Never send full entity payloads when the backend only needs an identifier.
- **Local object assembly (zero redundant refetches):** Backend mutations return only vital fields (e.g., `{ id, status }` or `204 No Content`). Assemble the item locally in client state from submitted form values + server-returned fields — never invent default backend statuses on the client and never fire a follow-up `GET` to refresh the item:
  ```ts
  // Backend returns vital fields { id, status }; client already owns origin, destination, departureAt
  const created = await createTrip(payload);
  setTrips((prev) => [
    { ...payload, ...created },
    ...prev.filter((t) => t.id !== created.id),
  ]);
  ```
- **No concurrent list refetch on mutation:** Update lists deterministically via `setState` keyed by `id` (deduplicating/replacing by `id`). Never trigger a parallel list `GET` in the same mutation cycle.
- **Backend owns domain rules:** Never duplicate authorization rules, quota/balance math, or status transitions on the frontend. Render server-provided flags/statuses and display the `message` field from backend `DomainError` JSON responses directly.

---

## 3. Data Fetching, State & TypeScript
- **Strict TypeScript:** Zero `any`, zero `@ts-ignore`, and zero non-null assertions (`!`) on API responses. Define request/response contracts once in each feature's `types.ts`.
- **Minimal state ownership:** Keep state local (`useState`). Store filters, search queries, and cursors in URL search params (`useSearchParams`). Avoid global state stores unless genuinely shared across unrelated routes.
- **Handle all 4 async UI states:** Every async view or mutation must explicitly handle `loading`, `empty`, `error` (displaying the API `message`), and `success`.
- **Race-safe requests & no waterfalls:**
  - Always pass an `AbortSignal` to `fetch` in `useEffect` (e.g., when `useSearchParams` changes) and abort in cleanup so stale responses never overwrite newer ones:
    ```ts
    useEffect(() => {
      const controller = new AbortController();
      fetchTrips(params, controller.signal)
        .then(setTrips)
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setError(err instanceof Error ? err.message : "Request failed");
        });
      return () => controller.abort();
    }, [params]);
    ```
  - Fetch independent resources in parallel via `Promise.all(...)` — never chain sequential `await` calls unless the second depends on the first's result.

---

## 4. Tailwind CSS & Visual Consistency
- Apply Tailwind utility classes directly in JSX. When repeated 3+ times, extract a React component — do not build custom `@apply` CSS abstractions.
- Use template literals for 1–2 conditional classes; use `cn(...)` from `src/shared/utils.ts` for 3+ conditional classes.
- Follow existing visual styles and patterns in `web/` — never invent new themes or design systems unless explicitly requested.

---
## 5. Testing (`Vitest` + Testing Library) & Verification
- **Test user behavior, not implementation:** Query DOM nodes via accessible roles and labels (`getByRole`, `getByLabelText`, `getByText`). Never assert internal React state, hook internals, or Tailwind class names.
- **What to cover:** User interactions (`userEvent`), form submission & validation feedback, `empty`/`loading`/`error` states (verifying backend `DomainError` `message` renders), and local state assembly after ID-only mutations (verifying the created item renders with its returned `id` without extra `GET` calls).
- **Single mock boundary & cleanup:** Mock strictly at `features/<feature>/api.ts` using typed `vi.fn()` stubs — never mock `shared/api.ts` or child React components. Ensure `vi.restoreAllMocks()` runs in `afterEach` so mocks never leak across tests.
- **Verification commands (sandbox):** Run from `frontend/` (or `web/`) with explicit timeouts and `/tmp` output redirection so test logs never flood context:
  ```bash
  cd frontend && timeout -k 3 25s npx tsc --noEmit --pretty false
  cd frontend && timeout -k 3 25s npx vitest run --silent --reporter=dot > /tmp/vitest.log 2>&1 || tail -n 25 /tmp/vitest.log