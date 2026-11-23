# E02-T01 Cluster Picker (J1)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D4; [ADR-003](../../adr/003-backend-storefront-contracts.md) D2; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J1, §5.1, §10
- **Backend Contracts:** R7 `MARKET-REQ-2026-11-23-zalo-location-token.md` (pending; Mini App nearest-first); `GET /local-market/clusters?lat=&lng=` ([Local Market SAD §8](../../backend-api/specs/02-14_SAD_Local_Market.md); backend E19-T02, E19-T04; [backend ADR-048](../../backend-api/adr/048-market-buyer-storefront-client.md) D2), approved, not built: provisional `clusters.mock.js`
- **Prerequisites:** E02-T13 (approved 2026-11-23, `b73ed07`)
- **Status:** approved (2026-11-23)

## Objective
Both apps: a cluster picker shown when no cluster is selected, listing clusters nearest first on the web when the buyer allows browser geolocation, alphabetical otherwise. The Mini App lists clusters alphabetically: `zmp-sdk` location is a token that only the backend can convert, so its nearest-first ordering waits for R7 (user decision 2026-11-23); selecting one persists `{id, name, salesChannelId, regionId}` and opens home; the current cluster can be changed from the shell. Query keys from `createQueryKeys('cluster')`. Excludes listings (E02-T02).

## Acceptance Criteria
- [x] Loading, empty (no cluster reachable), error by kind, and denied-location states, each tested
- [x] Selection persists across reload (web) and restart (Mini App storage fallback), and a cluster that later returns `404` clears the selection with a message
- [x] Keyboard and screen-reader use: the list is navigable, the selected cluster is announced; axe clean; 360 px without horizontal scroll on both apps
- [x] The provisional mock matches backend ADR-048 D2 fields and is used only when `VITE_USE_MOCKS=true` in development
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
  - Activated by the user (E02-T01 selected 2026-11-23).
  - Prerequisite: E02-T13 approved 2026-11-23, commit `b73ed07`. Its close-out changes are uncommitted and go into this task's first commit.
  - Backend, read 2026-11-23 in `backend-api/tasks/19-local-market.md`: E19-T02 and E19-T04, with the ADR-048 D2 and D9 amendment, are approved and not started. The cluster routes are therefore provisional; we build behind `clusters.mock.js` (RULES §3, rule 4).
  - Workspace: `main` at `e5080aa`, plus the uncommitted E02-T13 close-out.
- **References Consulted:**
  - backend Local Market SAD §8 (`GET /local-market/clusters?lat=&lng=`, `GET /local-market/clusters/{clusterId}`);
  - backend `tasks/19-local-market.md` E19-T02 and E19-T04;
  - ADR-003 D2; SAD §5.1, §5.4.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Blockers/Decisions:** the cluster routes are not built (provisional mock).
- **Next:** startup statement, then wait for approval before editing.

### 2026-11-23 (Session 1, startup)
- **Verified:** `zmp-sdk` 2.53.4 `apis/index.d.ts`: `getLocation()` returns `{ token }`, and `latitude`, `longitude` and `timestamp` are `@deprecated`. The SDK documentation says a server converts the token with Zalo's guide, which uses the app secret. The backend platform reference does not cover location.
- **Blockers/Decisions:**
  - The user approved the plan and chose "Alphabetical + backend request" (2026-11-23):
    - the Mini App lists clusters alphabetically in this task;
    - the web gets nearest-first;
    - new request R7 `MARKET-REQ-2026-11-23-zalo-location-token.md` asks the backend to accept the Zalo location token.
  - The objective is narrowed to match.
  - R6 (Mini App origin): its device confirmation is due "before the first Mini App task that calls the backend closes". This task calls the cluster routes only through the provisional mock, because they are not built. So the confirmation moves to the first Mini App task that calls a built route. Recorded here and in `tasks/README.md`.
- **Next:** implement: `shared-logic` cluster queries and adapter, mock, `ui` picker, app routes.

### 2026-11-23 (Session 1, implementation)
- **Hypothesis:** with no cluster selected, both apps open the picker. Choosing a cluster stores the four version 2 fields and opens home. A stored cluster that now answers `404` is cleared with a notice. Discriminating checks: the tests below and the mutations.
- **Verified** (Node 22, from the repository root):
  - `yarn lint`: clean.
  - `yarn test`: 21 files, 215 tests passed. New or changed:
    - `shared-logic/src/clusters/clusters.test.js`:
      - Vietnamese name order: An Phú, Dĩ An, Đông Hòa, Khu 9, Khu 10;
      - rounded `lat`/`lng` in the URL, with the backend's nearest-first order kept, and an empty result for an uncovered point;
      - unselectable clusters dropped; `fetchCluster` 404 gives `not-found`; the mock refuses a request without a key (401);
      - `applySelectedClusterCheck`: removed, updated, unchanged.
    - `utils.test.js`: `formatDistance`.
    - `ui/src/components/ClusterPicker.test.jsx`:
      - list text, `aria-current` and "Đang chọn"; Tab then Enter selects;
      - loading, network error with retry, both empty states;
      - every location status announced in the always-rendered `role="status"`; no location controls without `location`; the notice; axe in each.
    - Both apps' `App.test.jsx`:
      - redirect to `/chon-cho` (`/zapps/42/chon-cho`), and selection then home;
      - storage holding exactly `{ cluster: {id, name, salesChannelId, regionId} }`, version 2;
      - change cluster from the header (web) or home (Mini App);
      - web: no location request until the tap; nearest-first with rounded coordinates; "Xem tất cả chợ"; denied keeps the name order; no coordinates in storage;
      - `404` clears the selection with the notice; not-found page; axe.
  - `yarn check:deps`: "Dependency direction OK."
  - `yarn build`: both apps built.
  - Production bundles: `grep` finds no `cl_mock_`, `sc_mock` or `MOCK_NOT_FOUND` in `apps/buyer-web/dist` or `apps/buyer-zalo-app/www`.
  - Dev mode: `vite` dev server with the root `local.env` (`VITE_USE_MOCKS=true`, sample key). At 360 px the picker listed the 4 mock clusters, and no `/api` request reached the network (the one URL matching `/api/` was the source module `src/api/storefront-api.js`).
  - `yarn test:e2e`:
    - buyer-web: 22 passed. New `e2e/clusters.spec.js` (phone-360 and desktop):
      - first visit, select, reload persists, header link marks the current cluster;
      - geolocation allowed: only Ehome 3 with `N m`, `lat=10.7446&lng=106.614` in the request, back to all, nothing stored;
      - geolocation refused: explanation;
      - `404` re-read: notice and selection cleared.
      - Every API call carried `pk_e2e_placeholder`; axe and no horizontal scroll on the picker and home.
    - buyer-zalo-app: 10 passed. New `e2e/clusters.spec.js`: picker by name with no location button, select, restart (a new page load in zmp-sdk web mode) persists, "Đổi chợ" link inside the basename, `404` notice.
    - The shell specs now expect the picker at `/`, and every spec answers `/api` from the same mock (`e2e/checks.js` `serveMockApi`). Chrome's own "Failed to load resource … 404" line is allowed only in the two deliberate 404 tests.
  - Screenshots looked at (360 px): web picker, web home with the header cluster link, Mini App home with "Đổi chợ".
  - Mutations, each caught and then reverted:
    - unit: no name sort (5 failures); coordinates not rounded (3); `404` ignored (3); `removedCluster` persisted (3); no `aria-current` (3); location asked on load (2); home without redirect (4); web shell without the re-read (1);
    - browser: Mini App shell without the re-read (the Mini App `404` spec failed).
  - `git diff --check`: clean.
  - Not run:
    - a real Zalo client;
    - the R6 origin check (no built backend route);
    - an FCP measurement (E02-T14 owns the budget). The picker is its own lazy chunk.
- **References Consulted:** backend Local Market SAD §8 and its `market_cluster` table (for the provisional field names); backend `tasks/19-local-market.md`; `zmp-sdk` 2.53.4 `apis/index.d.ts` (`getLocation`); ADR-003 D2; SAD §4, §5.4, §9, §12.
- **Changes:**
  - `packages/shared-logic`:
    - new `src/clusters/clusters.js` with its tests;
    - new `src/mocks/{index,clusters.mock}.js`, exported as `./mocks`;
    - the cluster store's `removedCluster`, `removeUnavailableCluster` and `dismissRemovedCluster`;
    - `formatDistance`; `index.js`.
  - `packages/ui`: `ClusterPicker`, `ClusterList` and `LocationStatus`, with tests; `_cluster-picker.scss`.
  - `packages/styles`: the `crosshairs-gps` icon.
  - buyer-web:
    - `src/platform/location.js`; `pages/ClusterPickerPage.jsx`; `pages/HomePage.jsx`;
    - `app/AppLayout.jsx` (header cluster link, the re-read); routes; `_layout.scss`; `main.jsx` (dev-only mock);
    - the test; `e2e/{checks,shell.spec,clusters.spec}.js`.
  - buyer-zalo-app: the same pages without location; `AppLayout.jsx`; routes; `_layout.scss`; `main.jsx`; the test; `e2e/{checks,shell.spec,clusters.spec}.js`.
  - Config: `local.env.example` (`VITE_USE_MOCKS=false`). The user's gitignored `local.env` was set to `true`, since no cluster route is built.
  - SAD §3 (location row), §4 J1, §5.4 (cluster and mock conventions), §9 (R7 row, mock location), §12 (location data), §14 (R6 timing, the R7 question).
  - New backend request R7 (`backend-api/input/MARKET-REQ-2026-11-23-zalo-location-token.md`).
- **Blockers/Decisions:**
  - Local choices:
    - coordinates are rounded to 4 decimals;
    - the mock route modules live in `shared-logic/src/mocks/` rather than `api-client` (SAD §9 updated);
    - a 404 notice is held in the store in memory only;
    - the web header shows the cluster; the Mini App shows it on home, because Zalo draws its top bar.
  - Provisional: the cluster response field names wait for backend E19-T04.
  - R7 is pending.
- **Next:** user review.

### 2026-11-23 (Session 1, review change)
- **User direction (review):** "all request api must named in English". This was applied to every path:
  - the picker route `/chon-cho` became `/clusters`;
  - the made-up paths in tests became `/does-not-exist` (was `/khong-co`) and `/stalls/unknown` (was `/gian-hang/bat-ky`).
  - Buyer-facing Vietnamese text is unchanged.
  - The earlier ledger entries keep the old paths, as a record of what was run then.
- **Recorded:** SAD §4 (the naming rule and the route list) and RULES §9 ("Conventions that apply to every task"). Backend paths (`/local-market/clusters`) and R7 were already in English.
- **Verified:** `yarn lint` clean; `yarn test` 215/215; `yarn check:deps` OK; `yarn build` both apps; `yarn test:e2e` 22/22 web and 10/10 Mini App; `git diff --check` clean. A search of the app code finds no `chon-cho`, `khong-co` or `gian-hang`.
- **Next:** user review.

### 2026-11-23 (Session 1, close)
- **Approved:** by the user on 2026-11-23 ("Approved"). Commits `32bd4a4` (picker) and `8d21a45` (English route names).
- **Open after close:**
  - R7 (Mini App nearest-first) is pending.
  - The cluster routes stay provisional until backend E19-T04: when it lands, check `toClusterSummary()` against the real response.
  - The R6 device check is due with the first Mini App task that calls a built route.
- **Next:** none; the user selects the next task.
