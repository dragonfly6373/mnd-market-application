# E10-T03 Stubbed e2e for search

## Metadata
- **Owner:** not assigned and autopilot agent (run 25)
- **Branch:** sandbox/main
- **Parent Epic:** [10-storefront-search.md](../10-storefront-search.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-030](../../adr/030-storefront-search.md) D1–D6
- **Backend Contracts:** built `GET /search` (backend ADR-087, `CatalogSearchController`) and `GET /local-market/stalls?storeId=`; no MARKET-REQ
- **Prerequisites:** E10-T02 approved
- **Status:** blocked (host e2e run pending)

## Objective
`apps/buyer-web/e2e/search.spec.js` (4 tests) and `apps/buyer-zalo-app/e2e/search.spec.js` (3 tests), strict (console errors fail; the expected `404` of the switch-off test is named). No request before Enter; paging in the URL; unavailable state. `serveMockApi` takes `search` in both `checks.js`. The Mini App root URL has no trailing slash.

## Acceptance Criteria
- [ ] The specs are written and listed (done); the host run is pending, so this stays open.
- [x] Lint, check:deps, the touched vitest files and the build pass (ledger).
- [x] No secrets, price or personal data in code, bundles, logs or storage.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 25)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; full suite: not run (scoped per testing plan). `npx playwright test --list` lists the new specs in both apps; e2e skipped: host only.
- **References Consulted:** backend ADR-087, `CatalogSearchController`, `SearchHitView`, `SearchResultPage`, `SearchQueryService`; ADR-030; the listings and stalls code.
- **Changes:** both `e2e/search.spec.js`, both `e2e/checks.js`, web `e2e/discovery.spec.js` (the reload check names the home filter box).
- **Blockers/Decisions:** the ADR-030 ASSUMPTIONs (§3) need the user's confirmation. No MARKET-REQ: a hit maps to its stall through `ownerStoreId` (ADR-030 D4).
- **Next:** the host runs both `search.spec.js` and `discovery.spec.js` (web); then approve this brief, archive the epic and run the full gate.
