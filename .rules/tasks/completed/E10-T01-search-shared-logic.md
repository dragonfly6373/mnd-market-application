# E10-T01 Search in shared-logic and the mock

## Metadata
- **Owner:** not assigned and autopilot agent (run 25)
- **Branch:** sandbox/main
- **Parent Epic:** [10-storefront-search.md](10-storefront-search.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-030](../../adr/030-storefront-search.md) D2–D5, D7, D8; Storefront SAD §4 J12
- **Backend Contracts:** built `GET /search` (backend ADR-087, `CatalogSearchController`) and `GET /local-market/stalls?storeId=`; no MARKET-REQ
- **Prerequisites:** none open
- **Status:** approved (autopilot, 2026-12-04, run 25)

## Objective
`packages/shared-logic/src/search/search.js` (URL helpers, `toSearchHit`, `fetchSearch`, `searchProblem`, `useStoreSearch` with the stall lookup per `ownerStoreId`) and `mocks/search.mock.js` (the built route; `search: false` = `404`; a 45-product paging fixture `thử nghiệm`), exported and wired into `createStorefrontMockFetch`.

## Acceptance Criteria
- [x] The URL helpers repair `page` and cut `q` at 100; `toSearchHit` keeps an ID and title and reads no score (`search.test.js`).
- [x] Nothing is sent under 2 characters or without a cluster; a hit's stall is resolved by store; `404` is "unavailable", `400` "invalid".
- [x] The mock follows the built contract (bounds, paging, switch off).
- [x] Lint, check:deps, the touched vitest files and the build pass.
- [x] No secrets or personal data stored or logged (the text only in the URL and the query key).

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 25)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; full suite: not run (scoped per testing plan). vitest (`--maxWorkers=2`) `packages/shared-logic/src/search` (13 tests), `mocks` and `listings` suites pass.
- **References Consulted:** backend ADR-087, `CatalogSearchController`, `SearchHitView`, `SearchResultPage`, `SearchQueryService`; ADR-030; the listings and stalls code.
- **Changes:** `search/search.js`, `search/search.test.js`, `mocks/search.mock.js`, `mocks/listings.mock.js` (exports `MOCK_PRODUCTS`), `mocks/index.js`, `index.js`.
- **Blockers/Decisions:** the ADR-030 ASSUMPTIONs (§3) need the user's confirmation. No MARKET-REQ: a hit maps to its stall through `ownerStoreId` (ADR-030 D4).
- **Next:** none.

### 2026-12-04 (run 26)
- **Verified:** PASSED on host full gate at 5436ef1 (orchestrator, 2026-12-04): full gate at 8f88eca (lint, vitest 1038/1038, build, e2e) plus fix 5436ef1.
