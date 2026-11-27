# E02-T22 Align J1–J3 With the Built Backend Contracts (E19-T02, E19-T04)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (local only, no remote push)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md); [ADR-008](../../adr/008-stall-profile-capabilities.md) D1; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J1–J3, §5.4, §9
- **Backend Contracts:** built and approved: backend **E19-T02** ([brief](../../backend-api/tasks/completed/E19-T02-platform-cluster-management.md), approved 2026-11-23) and **E19-T04** ([brief](../../backend-api/tasks/completed/E19-T04-cluster-discovery-listings.md), approved 2026-11-26, commit `19ad353` in the backend); [Local Market SAD](../../backend-api/specs/02-14_SAD_Local_Market.md) §8 (API), §14; backend ADR-048 D2, ADR-051, ADR-057. Also built since staging: **E19-T14** `dineIn`/`deliveryNote` ([brief](../../backend-api/tasks/completed/E19-T14-stall-dine-in-delivery-note.md), approved 2026-11-27, backend commit `416db56`; ADR-062 D3). Not built, stay provisional: `photos` (E19-T16), `POST /local-market/clusters/nearby` (E19-T12). Clarification sent: [`MARKET-REQ-2026-11-27-storefront-contract-details`](../../backend-api/input/MARKET-REQ-2026-11-27-storefront-contract-details.md) (R18)
- **Prerequisites:** E02-T01, E02-T02, E02-T03, E02-T16 (approved)
- **Status:** approved (2026-11-27)

## Objective
Our cluster, listing, category and stall-profile code was written against **provisional** shapes, before backend E19-T04 was built (for example `stalls.js`: "the backend has not fixed the profile fields … assumed to be its table columns in camelCase"). Now that E19-T02 and E19-T04 are built, compare each assumption with the backend's documented contract, and fix any drift:
- `toClusterSummary`/cluster adapters and `clusters.mock.js` against `GET /local-market/clusters` and `GET /local-market/clusters/{clusterId}`;
- listing adapters (`toListing…`, `fetchListingsPage`, filters, `at`, pagination, `variants`, `stall.operatingAt`) and `listings.mock.js` against `GET /local-market/clusters/{clusterId}/listings`;
- `toStallProfile()` (the built fields: names, location, modes, hours, operating flags, `clusterId`, `contact`) and `stalls.mock.js` against `GET /local-market/stalls/{stallId}` and `?storeId=`;
- status codes and error codes the client handles (`404`, validation errors).

The source of truth is the backend's documentation (SAD, ADRs, the completed task briefs). If the docs and the backend's behaviour may differ, or the docs are silent, write a `MARKET-REQ` clarification (RULES §3); do not read the backend's source as authority. Where the client is right and the docs are wrong, write a request; do not change the client.

Exclusions: the routes not yet built (above) stay on their provisional mocks; no running backend is needed (that is E02-T08); no change to J4–J6.

## Acceptance Criteria
- [x] A field-by-field comparison table (client assumption → backend contract → action) recorded in the ledger, with doc references
- [x] Each drift fixed in the adapter and the mock in the same change, with unit tests; the "PROVISIONAL" notes updated to name what is now built and what is still provisional
- [x] Any doc gap or conflict becomes a `MARKET-REQ` clarification, listed in `tasks/README.md`
- [x] Both apps' J1–J3 e2e pass on the updated mocks
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass
- [x] No secret or personal data; `contact.zaloUserId` still never reaches the cache or the screen (ADR-003 D6)

## Implementation Steps
- [x] Read Local Market SAD §8 and §14, the E19-T02 and E19-T04 briefs (acceptance and ledger), and backend ADR-048 D2, ADR-051, ADR-057
- [x] Read `clusters.js`, `listings.js`, `stalls.js` and their mocks and tests
- [x] Build the comparison table and state which differences are real
- [x] Fix the smallest slice per endpoint and run focused validation; then the gates; update SAD §9

## Session Notes & Progress Ledger
### 2026-11-27 (staged)
- **Verified:** created at the user's choice (2026-11-27), when E02-T08 could not be activated. Backend status checked in the backend `tasks/` folder that day: E19-T02, E19-T04, E07-T20, E07-T21, E03-T13, E06-T13, E08-T06-B, E02-T24, E02-T27, E10-T04-B completed; E07-T18, E07-T19, E08-T15 not started; E07-T22, E08-T17, E19-T14 in backlog; E02-T25, E19-T16 not started.
- **Next:** activation when the user selects it.

### 2026-11-27 (Session 1)
- **Verified:** activated at the user's request ("Yes", 2026-11-27). Prerequisites approved: E02-T01, E02-T02, E02-T16 (2026-11-23), E02-T03 (2026-11-26), all in `tasks/completed/`. Backend E19-T02 (approved 2026-11-23) and E19-T04 (approved 2026-11-26, commit `19ad353`) briefs are in the backend `tasks/completed/`. Workspace on `main`; uncommitted: this brief, the epic and plan lines, and the E02-T08 activation-check note.
- **Changes:** brief moved from `backlog/` to `active/`; epic link updated.
- **Next:** after approval of the startup statement, read Local Market SAD §8 and §14, the E19-T02 and E19-T04 briefs, backend ADR-048 D2, ADR-051, ADR-057.

### 2026-11-27 (Session 1, implementation)
- **Verified:**
  - Discriminating check (stall profile): with the documented shape in the test fixture, before the fix `toStallProfile()` returned `null` (`stalls.test.js`: 6 failed, 8 passed), so every real stall page would have shown "not found"; after the fix 14/14.
  - Discriminating check (search limit): with the cut removed from `toListingFilters()`, the two new tests fail (the mock answers `400`, like the backend); restored, 22/22.
  - `yarn lint`: passed. `yarn test`: 44 files, 386/386 (380 before). `yarn check:deps`: "Dependency direction OK". `yarn build`: both apps built.
  - `apps/buyer-web` `yarn test:e2e`: 58/58. `apps/buyer-zalo-app` `yarn test:e2e`: 16/16. No e2e change was needed: the screens read the adapters' output, which did not change.
  - The profile test still asserts that `contact`, `zaloUserId` and a phone never reach the adapter's output (ADR-003 D6, ADR-001 D9). No secret in the diff.
- **Comparison** (client assumption → backend contract → action). Sources: Local Market SAD §8 "As implemented (E19-T04)", §9, §15; the E19-T04 brief Design and acceptance; ADR-048 D2, ADR-051 D1–D5, ADR-057 D1–D4; the E19-T14 brief; Product SAD §3.3 (thumbnails).

  | Area | Client assumption | Backend contract | Action |
  |---|---|---|---|
  | Cluster fields | `id`, `name`, `ward`, `district`, `salesChannelId`, `regionId`, `distanceM` | `{id, code, name, province, district, ward, addressLine, latitude, longitude, coverageRadiusM, salesChannelId, regionId}`, `distanceM` with a position (E19-T04) | Match. Mock gains `province`, `addressLine` |
  | Cluster order | name order without a position, backend order with one | name without, nearest first with (SAD §8) | Match. Mock now sorts by name too |
  | `?lat=&lng=` | both sent, rounded | both required and in range, else `400` | Match. Mock accepted one coordinate; now `400` |
  | Cluster detail | same fields as a list item | the cluster plus `adjacent` (E19-T04 Design) | Adapter ignores `adjacent`. Mock adds it. Exact nesting asked (R18 item 5) |
  | Cluster `404` | unknown, or key not reaching the channel | `404` both (ADR-048 D2) | Match |
  | Listing item | `productId, title, thumbnail, price, stall{id, name, operatingNow, operatingAt}, fulfillmentModes, variants` | same (E19-T04 Design, ADR-051 D4, ADR-057 D1) | Match. Mock sent an extra `categoryIds`; removed |
  | `thumbnail` | absolute `https` URL or not shown | a product image URL, absolute `https` (Product SAD §3.3) | Match. Null vs absent asked (R18 item 4) |
  | `price.amount` | whole VND, number or string | `numeric`, the example in Cart SAD §14 is a number | Match. Asked (R18 item 3) |
  | Listing query | `at` `HH:mm`, `page` from 0, `limit` 20, `fulfillment` values, `stallId` | same; `limit` 1–50; `q` at most 100 characters (E19-T04 Design) | **Drift:** `q` had no limit, so a long search got `400`. Fixed: `SEARCH_MAX_LENGTH`, the cut in `toListingFilters()`, and `maxLength` on `SearchBox`; the mock refuses `q` over 100 |
  | `meta` paging | `(page + 1) × limit < total` | `total` counts products before the price check (Q2 = A) | Match: a short page with more pages after it still pages correctly |
  | Stall profile | `displayName`, `buildingBlock`, `unitLabel` (guessed columns), `id`, `storeId`, `clusterId`, `fulfillmentModes`, `todayHours`, `operatingNow` | `{id, storeId, clusterId, name, locationLabel, fulfillmentModes, todayHours, operatingNow}` (SAD §8) | **Drift:** fixed in the adapter, the mock and the tests (`name`, `locationLabel`) |
  | `todayHours` | `{opening, closing}` as `HH:mm` | `{opening, closing}`, format not documented | Kept `HH:mm`. Asked (R18 item 1) |
  | `locationLabel` | (was joined on the client) | one string, joining not documented | Shown as sent. Asked (R18 item 2) |
  | Suspended stall | `operatingNow: false` shown as closed | served, `operatingNow: false` (Q3 = A); other stalls `404` | Match |
  | `dineIn`, `deliveryNote` | ADR-062 D3 | built by E19-T14, same shape | Match; notes say built |
  | `contact` | never read | absent until E19-T11 | Match |
  | `401` | ends the session only for a request that carried a person's token | SAD §8 "nobody gets `401`", E19-T04 acceptance "anonymous is `401`" | Conflict in the docs. Asked (R18 item 6). No client change |
- **Changes:**
  - `packages/shared-logic/src/stalls/stalls.js`: reads `name` and `locationLabel`; header names what is built (E19-T04, E19-T14) and what is provisional (`todayHours` format, `photos`).
  - `packages/shared-logic/src/listings/listings.js`: `SEARCH_MAX_LENGTH` (100) and the cut in `toListingFilters()`; notes updated (R8, R11 built). `src/index.js` exports `SEARCH_MAX_LENGTH`.
  - `packages/ui/src/components/Discovery.jsx`: `maxLength` on the search box.
  - `packages/shared-logic/src/clusters/clusters.js`: header updated to the built shape.
  - Mocks: `stalls.mock.js` (built profile shape), `listings.mock.js` (no `categoryIds`, `q` limit), `clusters.mock.js` (`province`, `addressLine`, name order, both coordinates, `adjacent`), `index.js` (header).
  - Tests: `stalls.test.js` (built shape; the guessed shape is not read), `listings.test.js` (2 tests for the limit), `clusters.test.js` (2 tests: built detail shape, one coordinate is `400`), `ui` `Discovery.test.jsx` (1 test for `maxLength`).
  - Comments only: both apps' `main.jsx` and `e2e/checks.js`, `buyer-web/e2e/clusters.spec.js`.
  - Docs: Storefront SAD §5.4 (adapter notes) and §9 (backend rows: E19-T04, ADR-057, ADR-062, R8, R9 now built; new R18 row); `tasks/README.md` R18 row and "Last Updated".
  - Backend input (new file only): `MARKET-REQ-2026-11-27-storefront-contract-details.md` (R18), a clarification with six items. Nothing else under `.rules/backend-api/` changed (`git status` in the backend repo shows only that file, untracked).
- **Blockers/Decisions:**
  - Scope: E19-T14 was approved on 2026-11-27, after this brief was staged. Its fields already matched (since E02-T17), so only the notes changed.
  - The `todayHours` format is the one real risk left: if the backend sends `HH:mm:ss`, the stall page shows no hours. It stays strict until R18 is answered, rather than guessing a second format.
  - The `?storeId=` profile route is not used by the client yet (E02-T10), so nothing was compared there beyond the shared profile shape.
- **Next:** user review.

### 2026-11-27 (Approval)
- The user approved E02-T22 after the ready-for-review report ("Approve").
- **Changes:** brief moved from `active/` to `completed/`; status `approved`; Epic 02 and storefront plan lines ticked.
- **Next:** R18 waits for the backend's answer; apply it (the `todayHours` format first) when it arrives. E02-T08 still waits for backend E07-T18, E07-T19, E08-T15, E07-T22, E08-T17.
