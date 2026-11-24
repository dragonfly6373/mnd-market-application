# E02-T03 Stall Detail (J3)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D9; [ADR-003](../../adr/003-backend-storefront-contracts.md) D6; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J3, §8
- **Backend Contracts:** `GET /local-market/stalls/{stallId}` ([Local Market SAD §8](../../backend-api/specs/02-14_SAD_Local_Market.md); backend E19-T04), approved, not built: provisional mock. **Blocker for the real contract:** R8 `MARKET-REQ-2026-11-23-stall-products.md` (pending): the listings `stallId` filter and `clusterId` on the profile
- **Prerequisites:** E02-T02 (approved 2026-11-23, `4403795`)
- **Status:** approved (2026-11-23)

## Objective
Stall screen: name, public location label (block and unit), today's hours, operating now, fulfillment modes, and products with add-to-cart entry points (wired in E02-T04). No phone ever; the Zalo contact element comes in E02-T11, so a `contact` field in the response is ignored here.

## Acceptance Criteria
- [x] A stall that is not operating shows its hours and disables ordering with a reason
- [x] A test proves no phone-like value and no `zaloUserId` from the mock is rendered or logged
- [x] Loading, not-found, and error states; axe clean; 360 px on both apps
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
  - Activated by the user (E02-T03 selected 2026-11-23).
  - Prerequisite: E02-T02 approved 2026-11-23 (`4403795`). Its close-out changes are uncommitted and go into this task's first commit.
  - Backend, read 2026-11-23:
    - `GET /local-market/stalls/{stallId}` (Local Market SAD §8): public profile with name, location label, fulfillment modes, today's hours, operating now, `storeId`, and `contact` after opt-in. Backend E19-T04 is approved, not started (`tasks/19-local-market.md`, unchecked). We build behind a provisional mock (RULES §3, rule 4).
    - **Gap:** no accepted contract lists one stall's products. The stall profile has no products. The listings route filters by `q`, `categoryId`, `at`, `fulfillment` only. The built storefront `GET /products?channelId=` (Product SAD §3.3) has no store filter and no prices. Products are store-owned (backend ADR-047 D4) but storefront reads did not change.
    - R6 and R7 still pending (files present in `backend-api/input/`).
  - Workspace: `main` at `4403795`, plus the uncommitted E02-T02 close-out.
- **References Consulted:** ADR-001 D9; ADR-003 D6; SAD §4 J3, §5.4, §8, §9, §12; backend Local Market SAD §5, §8, §9, §10; backend ADR-047 D4, ADR-048 D9, D10; Product SAD §3.3; backend Epic 19 E19-T04, E19-T11.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Blockers/Decisions:** the stall product list needs a backend request (proposed R8) and a user decision; raised with the startup statement.
- **Next:** startup statement, then wait for approval before editing.


### 2026-11-23 (Session 1, startup)
- **Blockers/Decisions:** the user approved the startup statement ("Approved", 2026-11-23). Read as the recommended option 1 for the products: R8 asks for a `stallId` filter on the cluster listings (and `clusterId` on the profile), and the product list is built behind the provisional mock.
- **Next:** write R8, then `shared-logic`, `ui`, the app pages.

### 2026-11-23 (Session 1, implementation)
- **Hypothesis:** the stall page sends one profile request and, once the profile names the cluster, one listings request with `stallId` and the market-time `at`. A `404` is final, with no retry and no products request. Only the whitelisted profile fields reach the cache, so no phone or `zaloUserId` can be shown, logged or stored. Discriminating checks: the tests below and the mutations.
- **Verified** (Node 22.22.2, from the repository root):
  - `yarn lint`: clean.
  - `yarn test`: 29 files, 265 tests passed (246 before). New:
    - `shared-logic/src/stalls/stalls.test.js`:
      - `toStallProfile` keeps only the public fields, so no contact, Zalo ID or phone;
      - malformed fields (no name, bad hours, unknown modes) are handled;
      - `stallPath` encodes the ID;
      - the mock profile carries the key and is "operating now" by the server clock; unknown stall `404`;
      - the `stallId` listings filter returns that stall's products, operating or not; a stall of another cluster gives an empty page.
    - `ui/src/components/Stall.test.jsx`:
      - the header: h1, location label, hours, badge, modes list;
      - a closed stall's notice, with or without hours;
      - the stall link rendered through `renderStallName`;
      - `inStall` cards without stall name or badge, and the stall's empty state;
      - axe.
    - `buyer-web/src/pages/StallPage.test.jsx` (12:30):
      - from home, the "Cơm Nhà Lan" link goes to `/stalls/stl_mock_lunch`: profile, 5 products, one listings request `{stallId, at=12:30, fulfillment=ALL, page=0, limit=20}`, one profile request, the document title, axe;
      - the closed morning stall shows its notice and menu;
      - an unknown stall shows not found with one request and no products request;
      - offline, then retry;
      - with no selected cluster, a link to the Sunview stall loads products from the profile's `clusterId`;
      - personal data: a response carrying the contact and two phone fields leaves no Zalo ID or phone in the DOM, the title, console calls, the query cache, or `localStorage`.
    - `buyer-zalo-app/src/pages/StallPage.test.jsx` (21:15): home → "Ăn Vặt Bé Na" under `/zapps/42`, 12 products, no Zalo ID in the DOM, axe; the closed lunch stall; not found with "Về trang chủ" → `/zapps/42`.
  - `yarn check:deps`: "Dependency direction OK." (`ui` gets the router link through `renderStallName`.)
  - `yarn build`: both apps built; `StallPage` is its own chunk (Mini App 2.74 kB, `www` 880 kB on disk). `grep` finds no `cl_mock_`, `stl_mock_`, `zl_mock_`, `cat_mock_`, `p_mock_` or `MOCK_NOT_FOUND` in `dist` or `www`.
  - `yarn test:e2e`:
    - buyer-web 30 passed (26 before). New `e2e/stall.spec.js`, browser and mock server at 12:30 (phone-360 and desktop): listing → stall page, one `stallId` request at `12:30`, title, no horizontal scroll, axe, back to home; the closed stall's notice and 5 products, axe; unknown stall not found.
    - buyer-zalo-app 12 passed (11 before). New `e2e/stall.spec.js` at 21:15: picker → home → stall under the basename, "Đang bán", 12 products, no `zl_mock_` text, 360 px, axe.
    - Every API call carried the key.
  - Screenshots looked at (360 px): web closed stall, Mini App night stall. The header wraps, and the notice is readable.
  - Mutations, each caught and then reverted (`yarn test`): profile keeps `contact` (3 failures); listings request without `stallId` (5).
  - `git diff --check`: clean.
  - Not run: a real Zalo client (E02-T08).
- **References Consulted:** Local Market SAD §3 (stall columns), §5, §8, §9, §10; backend ADR-047 D4, ADR-048 D9, D10; Product SAD §3.3; backend Epic 19; ADR-001 D9; ADR-003 D6; SAD §4, §5.4, §8, §12.
- **Changes:**
  - Backend request (new file, backend repository): `.rules/backend-api/input/MARKET-REQ-2026-11-23-stall-products.md` (R8). It asks for the listings `stallId` filter and `clusterId` on the profile. It also asks two questions: should a closed stall's products still be returned, and does the cluster listing hide stalls outside their hours (SAD §9 ordering vs the E19-T04 verification)?
  - `packages/shared-logic`:
    - new `src/stalls/stalls.js` with its test;
    - `listings/listings.js` (the `stallId` option);
    - new `src/mocks/stalls.mock.js`; `mocks/listings.mock.js` (exported `MOCK_STALLS` with location labels, the `stallId` filter); `mocks/index.js` (`now`); `index.js`.
  - `packages/ui`: new `components/Stall.jsx` with its test; `Discovery.jsx` (`renderStallName`, `inStall`); new `styles/_stall.scss`; `_discovery.scss` (the stall link); `styles/index.scss`; `index.js`.
  - Both apps: new `pages/StallPage.jsx` and its test; `app/routes.jsx` (`stalls/:stallId`); `pages/HomePage.jsx` (stall link); `_layout.scss`; `e2e/checks.js` (`now`); new `e2e/stall.spec.js`.
  - Records: SAD §4 (route list, J3), §5.4 (stalls, mocks), §9 (R8 row); `tasks/README.md` and `adr/INDEX.md` (R8; the INDEX table also gains the missing R7 row); Epic 02 line.
- **Blockers/Decisions:**
  - Local choices:
    - the stall name on a listing card is the link, and the whole card is not, so E02-T04 can put add-to-cart buttons on the card;
    - no add-to-cart buttons until E02-T04;
    - an unreadable profile is shown as not found;
    - the stall page does not require a selected cluster (shared links work).
  - Provisional: the profile fields wait for E19-T04, and the product list and `clusterId` for R8.
- **Next:** user review.

### 2026-11-23 (Session 1, close)
- **Approved:** by the user on 2026-11-23 ("approved"). Commit `0261e1d`.
- **Open after close:**
  - R8 (listings `stallId` filter, `clusterId` on the profile, and its two questions) is pending. When it is answered and E19-T04 lands, check `toStallProfile()` and the `stallId` request against the real contract.
  - E02-T04 adds the add-to-cart buttons and disables them from `stall.operatingNow`; E02-T11 adds Contact via Zalo.
  - The real Zalo client check belongs to E02-T08.
- **Next:** none; the user selects the next task.
