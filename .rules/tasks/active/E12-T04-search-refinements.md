# E12-T04 Search Refinements (result filters, price on a hit, region filter)

## Metadata
- **Owner:** not assigned and autopilot agent (runs 34, 35)
- **Branch:** sandbox/main
- **Parent Epic:** [12-unparked-buyer-features.md](../12-unparked-buyer-features.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-034](../../adr/034-unparked-buyer-features.md) D4 (amends ADR-030 §2); [ADR-030](../../adr/030-storefront-search.md) D2, D3, D4, D6, D8
- **Backend Contracts:** **R42** `MARKET-REQ-2026-12-04-search-refinements.md` (under `/contracts/backend-requests/`), answered by `/contracts/market-notes/STORE-ANSWER-2026-12-04-search-refinements.md` (backend ADR-094, E15-T09) and the user decision `DECISION-2026-12-04-search-r42-q1-q4.md`. Built: `GET /search?categoryId=` (category and descendants) and `categoryIds` on a hit, empty page until index `catalog_products/v2` (V105) is built. Not built yet: price on a hit (Q1 A, live), `minPrice`/`maxPrice` (Q2 A), `regionId` (Q3 A): store run 48. The fulfillment filter: closed (Q4 B).
- **Prerequisites:** slice 1: none. Slice 2: the store run 48 ANSWER (do not build against the fields before it)
- **Status:** active (slice 1 done, ready for review; slice 2 blocked on the store run 48 ANSWER)

## Objective
Slice 1 (done): a category filter on `/search` in both apps over `categoryId`, kept in the URL. Slice 2 (waits for the store run 48 ANSWER): a price on each result card (live, Q1 A), `minPrice`/`maxPrice` (Q2 A) and `regionId` (Q3 A), with the empty and error states for a refused filter. Closed: the fulfillment filter on search (user decision Q4 B: listing route only). Exclusions: price sorting, facet counts, suggestions, recent searches.

## Acceptance Criteria
- [x] (slice 1) The request carries only the parameters the store accepted (`categoryId`); the hit reader reads only the fields it documented (no PROVISIONAL mock for the new fields, ADR-034 D4).
- [x] (slice 1) `categoryId` lives in the URL and resets the page to 1.
- [ ] (slice 2) `minPrice`, `maxPrice`, `regionId` in the URL, after the store run 48 ANSWER. `fulfillment` is not built (closed, listing route only).
- [ ] (slice 2) A card shows the price from the hit (`formatVnd`), or no price when `null`.
- [x] (slice 1) Empty under a category, explained neutrally (the index may not be rebuilt) with "Xóa bộ lọc"; the `400` and `404` states stay; both apps; phone width 360 e2e listed, host e2e PENDING.
- [x] (slice 1) Lint, check:deps, touched vitest files, build, `playwright --list`.
- [x] No typed text or filter value stored or logged (ADR-030 D7).

## Implementation Steps
- [x] (slice 1) Read the store's answer. Extended `search.js` (URL helpers, `fetchSearch`, `useStoreSearch.filters`), the mock (`categoryId`, `categoryIds`, `categoryIndex: false`), `SearchFilters` (reuses `CategoryChips` and `useCategories`), `SearchResults` and both `SearchPage`s.
- [ ] (slice 2) After the store run 48 ANSWER: price on a hit, price range, region.
- [ ] Update ADR-030's successor note, SAD J-search row, `INDEX.md`.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 34)
- **Verified:** read `CatalogSearchController`, `SearchHitView`, V098 `search_document`, backend ADR-087 D3, D5, D9: no filter, price, category, fulfillment or region exists on the hit or the document. Nothing in D4 can be built without a new store field, so no code was written. No gate run (no code change).
- **References Consulted:** ADR-030, listings contract (`categoryId`, `fulfillment`, `price`), RULES §3 request template.
- **Changes:** wrote `/contracts/backend-requests/MARKET-REQ-2026-12-04-search-refinements.md` (R42): query parameters `categoryId`, `fulfillment`, `minPrice`, `maxPrice`, `regionId`; hit fields `price {amount, currencyCode}`, `categoryIds`, `fulfillmentModes`; the market's recommended region semantics (a: narrow within the channel).
- **Blockers/Decisions:** blocked on R42. Part with no new field: none (client-side filtering of a paged, relevance-ranked result would give wrong totals and pages, so it is not built).
- **Next:** when the store answers R42, activate this brief and build per the answer.

### 2026-12-04 (Session 2, run 35): slice 1, category filter
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`): `search.test.js`, `Search.test.jsx`, both apps' tests, 402 passed in 52 files (includes 5 new logic tests and 4 new UI tests); `playwright test --list search`: web 12 (6 × 2 projects), Zalo 5. e2e not run (host only). Full suite: not run (scoped per testing plan).
- **References Consulted:** the store answer and the user decision named above; `CategoryChips`, `useCategories`.
- **Changes:** `packages/shared-logic/src/search/search.js`, `mocks/search.mock.js`, `mocks/index.js` (option `searchCategoryIndex`), `packages/ui/src/components/Search.jsx` (`SearchFilters`, filtered empty state), both `SearchPage.jsx`, both `e2e/checks.js` and `search.spec.js`.
- **Blockers/Decisions:** slice 2 waits for the store run 48 ANSWER; the fulfillment filter is closed (user decision Q4 B). ASSUMPTIONs (need user confirmation): (1) the filter reuses the home category chips (all categories of the channel, label "Danh mục món"), not a separate control; (2) `categoryIds` on a hit is not read yet (nothing uses it); (3) the empty state under a category is worded neutrally for both "no match" and "index not built yet", since the client cannot tell them apart.
- **Next:** the store run 48 ANSWER, then slice 2; host e2e of slice 1.

### 2026-12-04 (Session 3, run 36): host evidence for slice 1
- **Verified (orchestrator, host):** scoped gate at `2015bc4` (merged, `main` = `sandbox/main`): lint, vitest 905/905, build, buyer-web e2e 12/12, buyer-zalo-app e2e 5/5 (log `logs/host-gate-market-scoped-2015bc4.log` on the host). Slice 1 host e2e is therefore no longer PENDING.
- **Next:** slice 2 per `STORE-ANSWER-2026-12-04-search-refinements-2.md`.
