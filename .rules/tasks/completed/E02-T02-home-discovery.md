# E02-T02 Home Discovery and Listings (J2)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D11; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J2, §5.2, §5.3
- **Backend Contracts:** `GET /local-market/clusters/{clusterId}/listings` ([Local Market SAD §8](../../backend-api/specs/02-14_SAD_Local_Market.md); backend E19-T04), approved, not built: provisional mock; categories from `GET /categories?channelId=` ([Product SAD](../../backend-api/specs/02-3_SAD_Product_Management.md) storefront routes; built, per backend E04-T08)
- **Prerequisites:** E02-T01 (approved 2026-11-23, `32bd4a4`, `8d21a45`)
- **Status:** approved (2026-11-23)

## Objective
Home for the selected cluster: the time-slot heading and default chip (`getTimeSlot`, Asia/Ho_Chi_Minh), category chips, search `q`, `at=HH:mm`, fulfillment filter, and paginated listing cards with VND prices (`formatVnd`). Excludes stall detail.

## Acceptance Criteria
- [x] Each time slot and its boundary minutes select the right default chip (tested with a fixed clock)
- [x] Filters and search update the query and the URL (web) without duplicate requests; pagination loads the next page
- [x] Loading, empty, error, and offline states; listing images have alt text or are decorative; axe clean; 360 px on both apps
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [x] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [x] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-23 (Session 1)
- **Verified:**
  - Activated by the user (E02-T02 selected 2026-11-23).
  - Prerequisite: E02-T01 approved 2026-11-23. Its close-out changes are uncommitted and go into this task's first commit.
  - Backend, read 2026-11-23:
    - `GET /local-market/clusters/{clusterId}/listings` (Local Market SAD §8, §9 phase 1 matching and ordering, page size at most 50): backend E19-T04, approved, not started. We build behind a provisional mock (RULES §3, rule 4).
    - `GET /categories?channelId=` (Product SAD): returns active, non-internal categories with published products on the channel. It is built: backend `tasks/completed/E04-T08-staff-catalog.md` lists it as an unchanged storefront route.
  - Workspace: `main` at `8d21a45`, plus the uncommitted E02-T01 close-out.
- **References Consulted:** ADR-001 D11; SAD §4 J2, §5.2, §5.3; backend Local Market SAD §8, §9; backend ADR-047 D13; Product SAD storefront routes.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Blockers/Decisions:**
  - Listings are provisional (E19-T04).
  - Open: which category is a time slot's default chip. ADR-001 D11 says the slot chooses it but names no mapping. This goes to the user with the startup statement.
- **Next:** startup statement, then wait for approval before editing.

### 2026-11-23 (Session 1, startup)
- **Blockers/Decisions:** the user approved the plan and chose "Handle table + fallback" (2026-11-23). A provisional table in `shared-logic` maps each time slot to category handles in priority order. The first handle that `GET /categories` returns for the cluster's channel becomes the default chip; otherwise "Tất cả". The handles get adjusted once the platform defines the market's real categories.
- **Next:** implement: `shared-logic` listings and categories queries and the slot table, mock, `ui` components, app home.

### 2026-11-23 (Session 1, implementation)
- **Hypothesis:** home for the selected cluster sends exactly one listings request, with `at` in market time and the slot's default category. Each filter change updates the URL and sends one new request. "Xem thêm" fetches the next page with the same `at`. Discriminating checks: the tests below and the mutations.
- **Verified** (Node 22, from the repository root):
  - `yarn lint`: clean.
  - `yarn test`: 25 files, 246 tests passed. New:
    - `shared-logic/src/listings/listings.test.js`:
      - request parameters, paging to the total, and accent-folded search (`bun rieu`, `co ba`);
      - category and fulfillment filters; categories by channel;
      - the adapters (whole VND only, `https` images only, known modes);
      - `hasNextPage`; the slot boundaries with a fixed clock (04:59, 05:00, 09:59, 10:00, 13:59, 14:00, 19:59, 20:00, 00:00) mapped to the default chip; the fallback to all;
      - reading and writing the URL parameters.
    - `ui/src/components/Discovery.test.jsx`: the heading and search form (labelled, Enter submits, clear); chips as one-pressed toggle groups; the card (VND price, "Đang bán" or "Chưa mở bán", decorative image); results (count announced, "Xem thêm", loading, offline with retry, both empty states, a later-page error keeping the cards); axe.
    - `buyer-web/src/pages/HomePage.test.jsx` (Date fixed at 07:30 market time):
      - default chip "Ăn sáng" in one request (`categoryId=cat_mock_breakfast`, `at=07:30`);
      - chip, delivery and "Tất cả" each update the URL and send one request;
      - typing "bun rieu" is committed once after the pause;
      - "Xem thêm" after the clock moved to 07:52 still sends `at=07:30`;
      - an empty search with "Xoá bộ lọc";
      - categories failing (500) falls back to all; offline listings with retry.
    - `buyer-zalo-app/src/pages/HomePage.test.jsx` (21:15): default "Ăn khuya", `at=21:15`, the pickup filter in the URL under `/zapps/42`.
  - `yarn check:deps`: "Dependency direction OK." (`useHomeDiscovery` takes the router's search params as arguments; `shared-logic` imports no router.)
  - `yarn build`: both apps built. `grep` finds no `cl_mock_`, `cat_mock_`, `p_mock_` or `MOCK_NOT_FOUND` in `dist` or `www`.
  - `yarn test:e2e`:
    - buyer-web 26 passed. New `e2e/discovery.spec.js`, with the browser clock fixed at 12:30 (phone-360 and desktop):
      - "Bữa trưa" with "Cơm" pressed, one request (`cat_mock_rice`, `12:30`), no horizontal scroll, axe;
      - the "Ăn vặt" chip and the search "banh" + Enter in the URL; a reload restores the same list and box text;
      - `?category=all`: 20 cards, then "Xem thêm" makes 22.
    - buyer-zalo-app 11 passed. New `e2e/discovery.spec.js` at 07:45: default "Ăn sáng", 2 cards, 360 px, axe, `?fulfillment=pickup` under the basename.
    - Every API call carried the key.
  - Screenshots looked at (360 px): web lunch home, Mini App morning home. The chips scroll inside their own row, and the delivery filter wraps.
  - Dev mode (`vite` dev server, the user's `local.env` with mocks): night slot, "Ăn khuya" pressed, 4 cards, and no API request on the network.
  - Mutations, each caught and then reverted (`yarn test`): no default chip (13 failures); no wait for the default (3, duplicate request); next page re-reads the clock (1); no typing pause (1); empty URL parameters kept (2); non-VND price shown (1); image not decorative (1); mock search not accent-folded (3).
  - `git diff --check`: clean.
  - Not run: a real Zalo client; an FCP measurement (E02-T14).
- **References Consulted:**
  - backend Local Market SAD §8, §9; Product SAD §3.3;
  - backend source, read-only: `common/api/PaginationMetadata.java` (`total`, `page`, `limit`, zero-based) and `catalog/dto/CatalogCategoryDto.java`;
  - ADR-001 D11; SAD §4, §5.3, §5.4.
- **Changes:**
  - `packages/shared-logic`:
    - new `src/listings/{listings,slot-categories,use-home-discovery}.js` with tests;
    - new `src/mocks/listings.mock.js`; `mocks/index.js`; `index.js`.
  - `packages/ui`: new `components/Discovery.jsx` with its test; `styles/_discovery.scss`; `index.js`.
  - Both apps: `pages/HomePage.jsx` and its new test; `_layout.scss` (`.home`); new `e2e/discovery.spec.js`.
  - SAD §4 J2, §5.3 (the slot-to-handle table), §5.4 (discovery conventions, mock modules), §9 (the categories row).
- **Blockers/Decisions:**
  - Local choices:
    - filters are in the URL in both apps, with `replace` so filters don't fill the history;
    - an absent `category` means the slot default, and `all` means none;
    - search is committed after 400 ms or on Enter;
    - cards are not links yet (stall detail comes in E02-T03);
    - images are decorative, because the title names the dish.
  - Provisional: the listing fields wait for E19-T04, and the slot-to-handle table for the market's real categories.
  - Risk to check when E19-T04 lands: catalog categories belong to stores. If each stall creates its own "Cơm", `GET /categories` may return several chips with the same name. The listings `categoryId` filter would then match one stall's category only.
- **Next:** user review.

### 2026-11-23 (Session 1, close)
- **Approved:** by the user on 2026-11-23 ("I approve E02-T02"). Commit `4403795`.
- **Open after close:**
  - Listings and categories-by-slot stay provisional until backend E19-T04: when it lands, check `toListingCard()` against the real response, and the slot-to-handle table against the market's real categories.
  - The per-store category risk recorded above (several chips named "Cơm") is checked with E19-T04.
  - The FCP measurement belongs to E02-T14; the real Zalo client check to E02-T08.
- **Next:** none; the user selects the next task.
