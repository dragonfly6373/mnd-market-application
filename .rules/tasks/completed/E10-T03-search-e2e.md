# E10-T03 Stubbed e2e for search

## Metadata
- **Owner:** not assigned and autopilot agent (run 25)
- **Branch:** sandbox/main
- **Parent Epic:** [10-storefront-search.md](10-storefront-search.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-030](../../adr/030-storefront-search.md) D1–D6
- **Backend Contracts:** built `GET /search` (backend ADR-087, `CatalogSearchController`) and `GET /local-market/stalls?storeId=`; no MARKET-REQ
- **Prerequisites:** E10-T02 approved
- **Status:** approved (autopilot, 2026-12-04, run 26)

## Objective
`apps/buyer-web/e2e/search.spec.js` (4 tests) and `apps/buyer-zalo-app/e2e/search.spec.js` (3 tests), strict (console errors fail; the expected `404` of the switch-off test is named). No request before Enter; paging in the URL; unavailable state. `serveMockApi` takes `search` in both `checks.js`. The Mini App root URL has no trailing slash.

## Acceptance Criteria
- [x] The specs are written and listed; host run PASSED at 5436ef1 (web search.spec.js and discovery.spec.js, Mini App search.spec.js 3/3).
- [x] Lint, check:deps, the touched vitest files and the build pass (ledger).
- [x] No secrets, price or personal data in code, bundles, logs or storage.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 25)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; full suite: not run (scoped per testing plan). `npx playwright test --list` lists the new specs in both apps; e2e skipped: host only.
- **References Consulted:** backend ADR-087, `CatalogSearchController`, `SearchHitView`, `SearchResultPage`, `SearchQueryService`; ADR-030; the listings and stalls code.
- **Changes:** both `e2e/search.spec.js`, both `e2e/checks.js`, web `e2e/discovery.spec.js` (the reload check names the home filter box).
- **Blockers/Decisions:** the ADR-030 ASSUMPTIONs (§3) need the user's confirmation. No MARKET-REQ: a hit maps to its stall through `ownerStoreId` (ADR-030 D4).
- **Next:** the host runs both `search.spec.js` and `discovery.spec.js` (web); then approve this brief, archive the epic and run the full gate.

### 2026-12-04 (Session 2, run 26)
- **Verified:** PASSED on host full gate at 5436ef1 (orchestrator, 2026-12-04; log `logs/host-gate-market-full-8f88eca.log`). At 8f88eca: lint clean, vitest 1038/1038, build OK, buyer-web 130/132, buyer-zalo-app 54/55. The 3 failures (the "search unavailable" test in both apps) came from the console listener storing only `message.text()`. Orchestrator fix 5436ef1 (test-only) stores `${message.text()} ${message.location().url}`; re-run web 8/8, Mini App 3/3.
- **Audit:** every e2e spec with an EXPECTED_404 rule was checked. Web specs record the URL in the stored text. Mini App orders, returns, bookings, surveys and chat pass the message object to a rule that reads `message.location().url`, so they match; no change needed.
- **Next:** none. Approved; Epic 10 closed.
