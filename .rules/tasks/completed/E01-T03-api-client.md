# E01-T03 API Client Package

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D4, D13; [SAD](../../specs/02-1_SAD_Storefront.md) §9, §10
- **Backend Contracts:** none
- **Prerequisites:** E01-T01
- **Status:** approved (2026-11-23)

## Objective
Create `packages/api-client`: a `createApiClient({ baseUrl, fetchImpl, getApiKey, getAccessToken, onUnauthorized })` with `get/post/put/patch/delete`; envelope unwrap of `{ data, meta, errors }` to `{ data, meta }`; one `ApiRequestError` with `kind` from the status (SAD §10), `errors`, and the request ID; `X-API-Key` and bearer injection; refusal to send anything that looks like a secret key; `AbortSignal` support; a mock switch that resolves `*.mock.js` adapters only when an explicit dev flag is set. No React imports. No endpoint functions yet.

## Acceptance Criteria
- [x] Tests with a stubbed `fetch` cover success, paginated `meta`, each error `kind`, network failure, and abort
- [x] Tests show `X-API-Key` and `Authorization` are sent when provided and omitted otherwise
- [x] With the dev flag off, a mock adapter is never used (test)
- [x] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [x] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [x] Read the cited ADR decisions and SAD sections
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-23 (Session 1)
- **Verified:** activated by the user (E01-T03 selected 2026-11-23). Prerequisite E01-T01 approved 2026-11-23 (`tasks/completed/E01-T01-workspace-root.md`, commit `75418e1`). Workspace: `main` at `75418e1`, uncommitted E01-T01 closing doc changes only.
- **References Consulted:** ADR-001 D4, D13; SAD §9, §10; Epic 01.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Next:** startup statement, then wait for approval before editing.

### 2026-11-23 (Session 1, implementation)
- **Hypothesis:** one `fetch`-based client can map every backend answer to `{ data, meta }` or one `ApiRequestError`, testable with a stubbed `fetch`. Confirmed.
- **Verified (Node v22.22.2, Yarn 1.22.22):**
  - `yarn lint` → pass. `yarn test` → 3 files, 45/45 pass (`packages/api-client/src/client.test.js`, `mock-fetch.test.js`, plus the root runner test). `yarn build` → `@mnd-market/api-client` skipped (no `build` script; apps bundle it from source), exit 0.
  - Tests cover success, pagination `meta`, 204, unreadable 2xx, each status kind (400, 401, 403, 404, 409, 410, 422, 429, 500, 503, unmapped 418), field and form errors, network failure, abort, signal forwarding, credentials sent or omitted, explicit header override, secret refusal, the 401 hook (sent token only; hook errors swallowed), mock routing, and the exact-`true` mock flag.
  - Mutation check: loosening `selectFetch` to a truthy test and disabling the `sk_` bearer check made 3 tests fail; restored, 45/45 pass.
  - `grep` finds no `react`, `react-dom`, or `zmp-sdk` imports under `packages/`.
- **References Consulted:** ADR-001 D4, D13; SAD §9, §10; backend `common/api/ApiResponse.java`, `ApiError.java` (`code`, `message`, `field`), `PaginationMetadata.java` (`total`, `page`, `limit`, `cursor`), `RequestLogContextFilter` (`X-Request-Id`), `ApiKeyType` (`pk`, `sk`); `mnd-admin-webapp` `http-client.js` secret guard.
- **Changes:** `packages/api-client/` (`package.json` with `.` and `./mock-fetch` exports; `src/index.js`, `client.js`, `errors.js`, `mock-fetch.js`, and two test files; `yarn.lock` unchanged, since the package has no dependencies); SAD §9.1 and §10 record the conventions.
- **Blockers/Decisions:**
  - Unmapped statuses (e.g. 405, 418) and unreadable 2xx bodies are `server`; 410 is `conflict`, as in the admin app.
  - `X-API-Key` is allow-listed to `pk_` values, stricter than refusing `sk_` only.
  - The mock helper is named `mock-fetch.js`, so the `*.mock.js` pattern stays reserved for provisional feature adapters.
- **Next:** local commit (with the E01-T01 closing doc changes), then user review.

### 2026-11-23 (Session 1, close)
- **Verified:** user approved E01-T03 on 2026-11-23 after review of commit `d070c09`.
- **Changes:** brief moved to `tasks/completed/`; Epic 01 checkbox ticked; ADR-001 implementation status updated.
- **Next:** user selects the next task (E01-T04 or E01-T02).
