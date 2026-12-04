# E12-T04 Search Refinements (result filters, price on a hit, region filter)

## Metadata
- **Owner:** not assigned and autopilot agent (run 34)
- **Branch:** sandbox/main
- **Parent Epic:** [12-unparked-buyer-features.md](../12-unparked-buyer-features.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-034](../../adr/034-unparked-buyer-features.md) D4 (amends ADR-030 §2); [ADR-030](../../adr/030-storefront-search.md) D2, D3, D4, D6, D8
- **Backend Contracts:** open **R42** `MARKET-REQ-2026-12-04-search-refinements.md` (under `/contracts/backend-requests/`); built `GET /search` (backend ADR-087 D5: no filter, no price, no region on a hit)
- **Prerequisites:** the store answers R42 and builds the fields (not started)
- **Status:** blocked (on R42, sent 2026-12-04)

## Objective
After the store answers: filter controls on `/search` (category, fulfillment, price range, region as the store decides) kept in the URL, a price on each result card, and the empty and error states for a refused filter, in both apps. Exclusions: price sorting, facet counts, suggestions, recent searches.

## Acceptance Criteria
- [ ] The request carries only the parameters the store accepted; the hit reader reads only the fields it documented (no PROVISIONAL mock for the new fields, ADR-034 D4).
- [ ] Filter state lives in the URL (`categoryId`, `fulfillment`, `minPrice`, `maxPrice`, English names); a changed filter resets the page to 1.
- [ ] A card shows the price from the hit (`formatVnd`), or no price when `null`.
- [ ] Empty (no hit under the filters, with "Xóa bộ lọc"), a `400` filter refusal and the existing `404` switch-off states; both apps; phone width.
- [ ] Lint, check:deps, touched vitest files, build, `playwright --list`.
- [ ] No typed text or filter value stored or logged (ADR-030 D7).

## Implementation Steps
- [ ] Read the store's answer and the built `GET /search` / `SearchHitView`.
- [ ] Extend `search.js` (`toSearchHit`, `fetchSearch`, URL helpers), the mock (only for the answered fields), `SearchResults` and both `SearchPage`s.
- [ ] Update ADR-030's successor note, SAD J-search row, `INDEX.md`.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 34)
- **Verified:** read `CatalogSearchController`, `SearchHitView`, V098 `search_document`, backend ADR-087 D3, D5, D9: no filter, price, category, fulfillment or region exists on the hit or the document. Nothing in D4 can be built without a new store field, so no code was written. No gate run (no code change).
- **References Consulted:** ADR-030, listings contract (`categoryId`, `fulfillment`, `price`), RULES §3 request template.
- **Changes:** wrote `/contracts/backend-requests/MARKET-REQ-2026-12-04-search-refinements.md` (R42): query parameters `categoryId`, `fulfillment`, `minPrice`, `maxPrice`, `regionId`; hit fields `price {amount, currencyCode}`, `categoryIds`, `fulfillmentModes`; the market's recommended region semantics (a: narrow within the channel).
- **Blockers/Decisions:** blocked on R42. Part with no new field: none (client-side filtering of a paged, relevance-ranked result would give wrong totals and pages, so it is not built).
- **Next:** when the store answers R42, activate this brief and build per the answer.
