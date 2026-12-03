# E10-T02 Search UI, page and entry points in both apps

## Metadata
- **Owner:** not assigned and autopilot agent (run 25)
- **Branch:** sandbox/main
- **Parent Epic:** [10-storefront-search.md](10-storefront-search.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-030](../../adr/030-storefront-search.md) D1, D2, D5, D6, D8; Storefront SAD §4 J12
- **Backend Contracts:** built `GET /search` (backend ADR-087, `CatalogSearchController`) and `GET /local-market/stalls?storeId=`; no MARKET-REQ
- **Prerequisites:** E10-T01 approved
- **Status:** approved (autopilot, 2026-12-04, run 25)

## Objective
`HeaderSearch`, `SearchPageBox`, `SearchResults` in `packages/ui` (and `SearchBox` labels as props); `SearchPage` and the `/search` route in `buyer-web` and `buyer-zalo-app`; the web strip below the header and the Mini App home entry.

## Acceptance Criteria
- [x] The bar sends no request while typing; Enter navigates to `/search?q=` (web strip, Mini App home); component and page tests in both apps.
- [x] Results page states: hint under 2 characters, loading, empty, unavailable (`404`), invalid (`400`), error with retry, cards with "Xem gian hàng", pager; axe clean.
- [x] The web header box is untouched (the strip sits outside `<header>`); the home filter box keeps its name (the web home test and `discovery.spec.js` now name it).
- [x] Lint, check:deps, the touched vitest files and the build pass.
- [x] No secrets or personal data in code, bundles, logs or storage.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 25)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; full suite: not run (scoped per testing plan). vitest (`--maxWorkers=2`): `Search.test.jsx` (ui 12 tests; web and Mini App pages 8 each), `Discovery.test.jsx`, both `HomePage.test.jsx`, both `app` folders, both `StallPage.test.jsx` pass (121 tests in the run). Browser check at phone width: e2e only (host).
- **References Consulted:** backend ADR-087, `CatalogSearchController`, `SearchHitView`, `SearchResultPage`, `SearchQueryService`; ADR-030; the listings and stalls code.
- **Changes:** `ui/components/Search.jsx`, `Search.test.jsx`, `Discovery.jsx` (label props), `styles/_search.scss`, `index.js`; web `AppLayout.jsx`, `routes.jsx`, `SearchPage.jsx`, `_frame.scss`, `Search.test.jsx`, `HomePage.test.jsx`; Mini App `HomePage.jsx`, `routes.jsx`, `SearchPage.jsx`, `Search.test.jsx`.
- **Blockers/Decisions:** the ADR-030 ASSUMPTIONs (§3) need the user's confirmation. No MARKET-REQ: a hit maps to its stall through `ownerStoreId` (ADR-030 D4).
- **Next:** E10-T03.

### 2026-12-04 (run 26)
- **Verified:** PASSED on host full gate at 5436ef1 (orchestrator, 2026-12-04): full gate at 8f88eca (lint, vitest 1038/1038, build, e2e) plus fix 5436ef1.
