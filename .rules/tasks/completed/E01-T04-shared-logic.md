# E01-T04 Shared Logic Package

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D5, D11, §5.3–5.4; [SAD](../../specs/02-1_SAD_Storefront.md) §5
- **Backend Contracts:** none
- **Prerequisites:** E01-T01, E01-T03
- **Status:** approved (2026-11-23)

## Objective
Create `packages/shared-logic`: `useClusterStore` (id, name, publishable key; persisted), `useCartStore` (stall ID → cart ID, current stall; persisted, IDs only), `useSessionStore` (memory only); a storage wrapper that survives a throwing or empty store; `createQueryClient()` (retry only network and 5xx, at most 2; never mutations) and `createQueryKeys(domain)`; `formatVnd()` (`35.000 ₫`); `getTimeSlot(date)` and `toMarketTime(date)` (`HH:mm` in `Asia/Ho_Chi_Minh`). Depends only on `api-client`. No DOM or Zalo imports.

## Acceptance Criteria
- [x] Time-slot tests cover every boundary in SAD §5.3, including 04:59, 05:00, 10:00, 14:00, 20:00, and a device in another time zone
- [x] Store tests show persisted state holds only IDs, the cluster name, and the publishable key, and that a throwing storage falls back to defaults
- [x] Query client tests show 4xx is not retried and 5xx is retried at most twice
- [x] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [x] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [x] Read the cited ADR decisions and SAD sections
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-23 (Session 1)
- **Verified:** activated by the user (E01-T04 selected 2026-11-23). Prerequisites approved 2026-11-23: E01-T01 (`75418e1`) and E01-T03 (`d070c09`), briefs in `tasks/completed/`. Workspace: `main` at `d070c09`, uncommitted E01-T03 closing doc changes only.
- **References Consulted:** ADR-001 D5, D6, D11, §5.3–5.4; SAD §5, §6, §9.1; Epic 01.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Next:** startup statement, then wait for approval before editing.

### 2026-11-23 (Session 1, implementation)
- **Hypothesis:** the stores, storage, query client, and helpers can be fully tested in Node without a browser or React rendering. Confirmed.
- **Verified (Node v22.22.2, Yarn 1.22.22):**
  - `yarn lint` → pass. `yarn test` → 7 files, 107/107 pass (62 in `packages/shared-logic`). `yarn build` → both packages skipped (no `build` script), exit 0.
  - `TZ=America/New_York yarn test packages/shared-logic/src/utils` → 27/27, so market time does not depend on the device zone.
  - Time-slot boundaries tested at 04:59, 05:00, 09:59, 10:00, 13:59, 14:00, 19:59, 20:00, 23:59, 00:00, plus instants written in UTC and UTC-5.
  - Persistence: hydration from a memory backend; writes hold only the cluster (id, name, key) and cart IDs, and never the session token; corrupt JSON, another version, and malformed state fall back to defaults; a throwing backend, a missing `localStorage`, and a throwing `localStorage` getter never throw.
  - Query client, with real TanStack retries and `retryDelay: 0`: 503, 500, and no response → 3 attempts; 400, 404, 429, an unreadable 200, and an abort → 1; a mutation on 503 → 1, and a `retry: 5` override still gives `false`.
  - Mutation check: retrying every error (4 failures), skipping the persisted-cluster validation (1), an off-by-one slot boundary (5), and dropping the line-count condition from the D6 rule (1) were all caught; restored files are identical, 62/62 pass.
  - No `react-dom`, `zmp-sdk`, or `zmp-ui` imports under `packages/`.
- **References Consulted:** ADR-001 D5, D6, D11, §5.3, §5.4; SAD §5, §6, §9.1.
- **Changes:** `packages/shared-logic/` (`package.json`; `src/index.js`, `storage.js`, `stores/{cluster,cart,session}-store.js`, `query/{query-client,query-keys}.js`, `utils/{format,time-slot}.js`, and 4 test files); `yarn.lock` (zustand 5.1.0, @tanstack/react-query 5.107.1, react 18.3.1); SAD §5.4 records the conventions.
- **Blockers/Decisions:**
  - React 18.3.1 (ADR-001 D3) is a peer dependency, plus a dev dependency for tests. Yarn 1 still warns "unmet peer dependency react", because it checks peers against the root; the warning goes away once the apps depend on React (E01-T05, E01-T06).
  - Mapping time slots to default category chips is deferred to E02-T02, because backend category IDs are not known yet.
  - A selected cluster must carry a `pk_` key; changing cluster does not clear cart pointers. E02-T01 decides whether it should.
  - The session store has an `expired` status, so the UI can tell "signed out" apart from "session ended".
- **Next:** local commit (with the E01-T03 closing doc changes), then user review.

### 2026-11-23 (Session 1, close)
- **Verified:** user approved E01-T04 on 2026-11-23 after review of commit `fdeb431`.
- **Changes:** brief moved to `tasks/completed/`; Epic 01 checkbox ticked; ADR-001 implementation status updated.
- **Next:** user selects the next task (E01-T02 is the remaining prerequisite of E01-T05 and E01-T06).
