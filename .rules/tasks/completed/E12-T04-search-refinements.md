# E12-T04 Search Refinements (result filters, price on a hit, region filter)

## Metadata
- **Owner:** not assigned and autopilot agent (runs 34, 35, 36)
- **Branch:** sandbox/main
- **Parent Epic:** [12-unparked-buyer-features.md](12-unparked-buyer-features.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-034](../../adr/034-unparked-buyer-features.md) D4 (amends ADR-030 §2); [ADR-030](../../adr/030-storefront-search.md) D2, D3, D4, D6, D8
- **Backend Contracts:** **R42** `MARKET-REQ-2026-12-04-search-refinements.md` (under `/contracts/backend-requests/`), answered by `/contracts/market-notes/STORE-ANSWER-2026-12-04-search-refinements.md` (backend ADR-094, E15-T09) and the user decision `DECISION-2026-12-04-search-r42-q1-q4.md`. Built: `GET /search?categoryId=` (category and descendants) and `categoryIds` on a hit, empty page until index `catalog_products/v2` (V105) is built. Not built yet: price on a hit (Q1 A, live), `minPrice`/`maxPrice` (Q2 A), `regionId` (Q3 A): store run 48. The fulfillment filter: closed (Q4 B).
- **Prerequisites:** slice 1: none. Slice 2: the store answer `STORE-ANSWER-2026-12-04-search-refinements-2.md` (backend ADR-095, merged at store `7fb9fdc2`): received
- **Status:** approved (autopilot run 36, 2026-12-04; both slices done; host e2e of slice 2 PENDING)

## Objective
Slice 1 (done): a category filter on `/search` in both apps over `categoryId`, kept in the URL. Slice 2 (waits for the store run 48 ANSWER): a price on each result card (live, Q1 A), `minPrice`/`maxPrice` (Q2 A) and `regionId` (Q3 A), with the empty and error states for a refused filter. Closed: the fulfillment filter on search (user decision Q4 B: listing route only). Exclusions: price sorting, facet counts, suggestions, recent searches.

## Acceptance Criteria
- [x] (slice 1) The request carries only the parameters the store accepted (`categoryId`); the hit reader reads only the fields it documented (no PROVISIONAL mock for the new fields, ADR-034 D4).
- [x] (slice 1) `categoryId` lives in the URL and resets the page to 1.
- [x] (slice 2) `minPrice` and `maxPrice` in the URL (whole VND, repaired when edited, page resets to 1). `regionId`: not needed in the UI, never sent (see Session 4). `fulfillment` is not built (closed, listing route only).
- [x] (slice 2) A card shows the price from the hit (`formatVnd`), or no price when `null` (never "0 đ"); the price range is validated client-side with the store's rules; "Xóa bộ lọc" clears category and range; the empty state is neutral. Unit tests; desktop and 360 px specs listed, host e2e PENDING.
- [x] (slice 1) Empty under a category, explained neutrally (the index may not be rebuilt) with "Xóa bộ lọc"; the `400` and `404` states stay; both apps; phone width 360 e2e listed, host e2e PENDING.
- [x] (slice 1) Lint, check:deps, touched vitest files, build, `playwright --list`.
- [x] No typed text or filter value stored or logged (ADR-030 D7).

## Implementation Steps
- [x] (slice 1) Read the store's answer. Extended `search.js` (URL helpers, `fetchSearch`, `useStoreSearch.filters`), the mock (`categoryId`, `categoryIds`, `categoryIndex: false`), `SearchFilters` (reuses `CategoryChips` and `useCategories`), `SearchResults` and both `SearchPage`s.
- [x] (slice 2) Price on a hit, price range; region closed as not needed in the UI.
- [x] SAD J12 search row, `INDEX.md`, `QUICK-REFERENCE.md`, inventory, roadmap.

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

### 2026-12-04 (Session 4, run 36): slice 2, price on a hit and price range; task closed
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`) on `search.test.js`, `mocks`, `Search.test.jsx`, both apps' `Search.test.jsx`: 61 passed (new: 6 logic tests, 5 UI tests). `playwright test --list`: buyer-web 20 (10 × 2 projects, desktop and phone-360), buyer-zalo-app 9. e2e not run (host only). **Full suite (Epic 12 closes): `npx vitest run --maxWorkers=2`: 112 files, 1146 tests passed** (MemAvailable 5.6 GiB before the run).
- **References Consulted:** `STORE-ANSWER-2026-12-04-search-refinements-2.md` (backend ADR-095); `clusters.js`, `cluster-store.js` (region); `formatVnd`.
- **Changes:** `search.js` (`price` on a hit, `cleanPriceBound`, `validatePriceRange`, `minPrice`/`maxPrice` in URL helpers, `fetchSearch`, query key, `filters.price`, `showClear`, `results.priceFiltered`), `search.mock.js` (price, inclusive bounds, `400 invalidFilter`, option `searchRegionLinked`), `Search.jsx` (`PriceFilter`, price on the card, "Xóa bộ lọc" in the filter bar while the result is not empty, price-filtered empty words), `_search.scss`, both `e2e/checks.js` and `search.spec.js`.
- **Region decision:** the only buyer region is the selected cluster's `regionId`, which is the channel's region (`salesChannelId` and `regionId` come together from the same cluster). No buyer choice can differ from the channel, so a `regionId` filter would change nothing: no control, none sent. Closed as "not needed in the UI (store supports it)".
- **Blockers/Decisions:** ASSUMPTIONs (need user confirmation): (1) the price is shown as a plain price line on the card (`listing-card__price`) below the stall name; (2) the range is applied with an "Áp dụng" button, not while typing; (3) the min/max inputs accept dots, commas and spaces as thousands marks and send whole digits only (the store accepts decimals; the UI does not); (4) a maximum below the minimum in an edited URL is dropped, not sent; (5) a channel without a region link and a freshly promoted index both give a neutral empty page ("Chưa có kết quả … với bộ lọc này") because the client cannot tell them apart; (6) the store's own ASSUMPTIONs (empty price page until the first refresh tick; refresh limits) stay open on the store side. Host: V106/V107 must run and the market clusters' channels must be linked to a region (`PUT .../sales-channels/{id}/region`) before a price shows on the host.
- **Next:** host e2e of slice 2; none for this task.

### 2026-12-04 (Session 5, run 37): host evidence for the full Epic 12 gate
- **Verified (orchestrator, host):** FULL gate at `71c4843` (`main` = `sandbox/main`, Epic 12 closed): lint, vitest 1146/1146, build, buyer-web e2e 154/154, buyer-zalo-app e2e 66/66 (host log `logs/host-gate-market-full-71c4843.log`, exit=0). The slice 2 host e2e is therefore no longer PENDING.
- **Blockers/Decisions:** run-36 ASSUMPTIONs 1-5 stay open as ASSUMPTIONs.
