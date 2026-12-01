# E02-T15 Mini App Clusters Nearest First

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §3 (location row), §4 J1, §9 (contract row), §12 (personal data), §14 (the R7 open question); [ADR-001](../../adr/001-storefront-architecture.md) D14 (Mini App budgets); [ADR-003](../../adr/003-backend-storefront-contracts.md) D2 (storefront key); [ADR-012](../../adr/012-zalo-mini-app-sign-in.md) (the Zalo binding passes tokens straight on, never kept). [ADR-013](../../adr/013-mini-app-nearby-clusters.md) D1–D6 (APPROVED 2026-12-01).
- **Backend Contracts:** [backend ADR-054](../../backend-api/adr/054-cluster-discovery-zalo-location-token.md) D1–D7, D9: `POST /local-market/clusters/nearby` with `{zaloAccessToken, zaloLocationToken}` (non-blank, at most 4096 characters), the storefront key and no sign-in; the response is the `?lat=&lng=` list without distance or coordinates; `400`, `422 LOCATION_TOKEN_INVALID`, `503 LOCATION_UNAVAILABLE` → alphabetical; the client allows about 6 s. [Zalo Mini App platform reference](../../backend-api/specs/E02-T25_Zalo_Mini_App_Platform_Reference.md) §3A (single-use token, 2-minute expiry). [Local Market SAD](../../backend-api/specs/02-14_SAD_Local_Market.md) §8. **Not built:** backend E02-T28 (after E02-T25) and E19-T12 (after E19-T04 and E02-T28), none started, so this task runs on a provisional mock of the route.
- **Prerequisites:** E02-T01 (cluster picker), E02-T09 (Mini App Zalo binding and `getAccessToken`), E02-T22 (built cluster shape): all approved. The backend contract is accepted (ADR-054, the answer to R7).
- **Status:** approved (2026-12-01)

## Objective
Mini App (`buyer-zalo-app`) clusters nearest first after an explicit tap, through shared code:
- **`shared-logic`:** `fetchNearbyClusters(apiClient, { zaloAccessToken, zaloLocationToken, signal })` posts the two tokens in the body and maps the response with `toClusterSummary()`, keeping the backend's order. A `useNearbyClusters(platform)` hook runs it as a mutation whose function asks the platform binding for both tokens itself, so the tokens are never mutation variables, query keys, or cache entries. The request is aborted after 6 s (ADR-054 D6).
- **Mock:** `POST /local-market/clusters/nearby` in `clusters.mock.js`, shaped like ADR-054 D1, D5: key required; `400` for a missing, blank, or oversized field; fictional location tokens that resolve to a mock point (covering clusters, nearest first, no `distanceM`), a `422 LOCATION_TOKEN_INVALID` token, and a `503 LOCATION_UNAVAILABLE` token. Marked provisional until backend E19-T12.
- **Zalo binding:** `getLocationToken()` in `platform/zalo.js` wraps `getLocation()`. It returns the token, or `null` when Zalo gives none (the SDK returns `""` outside the Zalo app), and rejects when the buyer declines.
- **Mini App picker:** passes the shared `location` controls to `ClusterPicker`, as the web does. "Dùng vị trí của tôi" → locating → the nearby list ("Các chợ phục vụ vị trí của bạn, gần nhất trước.", no distance shown) with "Xem tất cả chợ". A declined prompt → "Bạn chưa cho phép dùng vị trí…"; no token, no access token, `422`, `503`, `400`, a timeout, or offline → "Chưa lấy được vị trí lúc này…" with "Thử lấy vị trí lại", which asks Zalo for a fresh token. The alphabetical list stays on screen in every failure. No covering cluster → the existing empty state with "Xem tất cả chợ".
- The web picker is unchanged.

**Exclusions:**
- the real route and the live Zalo checks (backend E02-T28 D9, E19-T12); our own real-device check belongs with the E02-T08 device checks once E19-T12 is built;
- granting the `getLocation` API permission to the Mini App ID in the Zalo console (an operations step, needed before ordinary users can share their location; recorded for E02-T08);
- distance on the Mini App list (`distanceMeters` deferred, backend ADR-054 §3);
- asking for location automatically, or remembering that the buyer allowed it.

## Acceptance Criteria
- [x] `fetchNearbyClusters()` sends `POST /local-market/clusters/nearby` with exactly `{zaloAccessToken, zaloLocationToken}` in the body and the storefront key, and keeps the backend order; malformed clusters are dropped; unit tests against the mock
- [x] The tokens never appear in a URL, a header, a query key, the mutation's variables, storage, or a log; the response's clusters carry no coordinates or distance into the UI; checked by test and by grep of the built bundle for the mock tokens
- [x] Mini App: the location panel works as described: on, declined, no token, `422`, `503`, timeout and offline each end with the right message and the alphabetical list kept; a retry asks for a new token; page tests with a fake binding
- [x] No request is made, and no Zalo prompt is shown, before the buyer taps
- [x] Phone width (360 px); e2e for the Mini App picker with the `zmp-sdk` stand-in (`getLocation`), on and failed; web picker e2e unchanged
- [x] Mini App package stays under the ADR-001 D14 budget (`www/` 1.1 MB of 3 MB)
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and `yarn test:e2e` pass

## Implementation Steps
- [x] Read the cited contract and the nearest owning code and tests (`clusters.js` and its test, `clusters.mock.js`, both `ClusterPickerPage.jsx`, `ui` `ClusterPicker.jsx`, `platform/zalo.js`, `e2e/zmp-sdk-stand-in.js`, `zmp-sdk` `getLocation` types)
- [x] State a local hypothesis and a discriminating check
- [x] Implement the mock and `fetchNearbyClusters()`, then the hook, then the binding and the Mini App page; run focused tests after each slice
- [x] Run the required gates; update SAD §3, §4 J1, §9, §12, §14, the ADR INDEX R7 row, and write ADR-013 (PROPOSED)

## Session Notes & Progress Ledger
### 2026-12-01 (Session 1, activated)
- **Verified:**
  - Backend at `598a4ac` (two commits after `17732ca`, both E09-T11): E02-T25, E02-T28 and E19-T12 not started (backend `tasks/README.md`, `tasks/19-local-market.md`); ADR-054 approved, not implemented; no backend ADR after ADR-067.
  - R20 and R21 still unprocessed: both files are still in `backend-api/input/`, with no outcome in the backend `adr/INDEX.md`.
  - `zmp-sdk` `getLocation()`: resolves `{ token }` (`latitude` and `longitude` deprecated); always `""` in the development environment; rejects when the buyer declines; needs the API permission granted to the Mini App ID, or it fails for ordinary users (not for developers and admins); Zalo's policy 3.3.4 asks that the purpose be explained before the prompt.
  - Workspace: `main`, clean, two commits ahead of `origin/main` (`450bfa9`, `b256647`, not pushed).
- **References Consulted:** backend ADR-054; Zalo reference §3A; Storefront SAD §3, §4 J1, §14; `clusters.js`, `clusters.mock.js`, both `ClusterPickerPage.jsx`, `ClusterPicker.jsx`, `platform/zalo.js`, `zmp-sdk-stand-in.js`.
- **Changes:** brief written at activation (as with E02-T11), in `active/`; epic link and note.
- **Blockers/Decisions:**
  - User decision 2026-12-01: activate E02-T15 on a provisional mock of the route, with E02-T08 parked.
  - Proposed for approval with the startup statement: (1) a purpose line in the Mini App panel before the tap, "Chia sẻ vị trí để xem các chợ gần bạn trước. Vị trí chỉ dùng để sắp xếp danh sách, không được lưu lại." (Zalo policy 3.3.4); the web panel stays as it is; (2) record the client decisions as ADR-013 (PROPOSED) in stage 7, since §10 asks for an ADR for a platform-specific behavior that relies on a backend contract.
  - Risk outside our control: backend ADR-054 D9(c), whether `getAccessToken()` returns a token to a buyer who gave no user-info consent. If not, the backend amends D2; until then our client treats a missing access token as "unavailable" and keeps the alphabetical list.
- **Next:** after approval, the mock route and `fetchNearbyClusters()` with its tests.

### 2026-12-01 (Session 1, implemented)
- **Hypothesis:** a provisional mock route plus a variable-less mutation that fetches both tokens through the Zalo binding gives the Mini App nearest-first ordering, with no change to `ui` except an optional purpose line, and keeps the tokens out of every cache. The check: page tests that inspect the query keys, the mutation cache and storage after a located list, plus the failure cases. Confirmed.
- **Verified:**
  - `yarn lint` passes; `git diff --check` clean; local links in the changed records resolve.
  - `yarn test`: 52 files, 499/499 (475 before the task).
  - `yarn check:deps`: "Dependency direction OK."
  - `yarn build`: both apps; Mini App `www/` 1.1 MB (budget 3 MB, ADR-001 D14).
  - `yarn test:e2e`: 66/66 web (unchanged) and 25/25 Zalo (21 before): the new `clusters-nearby.spec.js` (on, then by name again; a refused token then a retry; declined), and in `clusters.spec.js` the real `zmp-sdk` outside Zalo: a tap ends in "unavailable" at once, with no request.
  - `grep -rlE "zloc_mock|zat_mock|MOCK_ZALO_LOCATIONS"` over `apps/buyer-web/dist` and `apps/buyer-zalo-app/www`: no match.
  - Screenshots at 360 px seen: before the tap (purpose line), nearby list, unavailable with retry. No sideways scroll; axe clean.
- **References Consulted:** `zmp-sdk/apis` `getLocation` docs and `constants.js` (`USER_DENIED` -2002, the native -1 of `GET_LOCATION` mapped to it); backend ADR-054 D1, D5–D7, D9; Zalo reference §3A.
- **Changes:**
  - `shared-logic`: `clusters.js` (`fetchNearbyClusters`, `locateNearbyClusters`, `useNearbyClusters`, `NearbyFailure`, `NearbyClustersError`, `NEARBY_TIMEOUT_MS`), `index.js`; `mocks/clusters.mock.js` (provisional `POST /local-market/clusters/nearby`, `MOCK_ZALO_LOCATIONS`), `mocks/index.js`.
  - `ui`: `ClusterPicker.jsx` (optional `location.purpose`), `_cluster-picker.scss` (`.location-panel__purpose`, tokens only).
  - `buyer-zalo-app`: `platform/zalo.js` (`readLocationToken`, `getLocationToken`), `app/zalo.js` (comment), `pages/ClusterPickerPage.jsx`, `e2e/zmp-sdk-stand-in.js` (`getLocation`).
  - Tests: `clusters.test.js` +6; `ClusterPicker.test.jsx` +6; `zalo.test.js` +2; Mini App `ClusterPicker.test.jsx` new, 10; `App.test.jsx` (location now offered, not asked); e2e `clusters-nearby.spec.js` new, 3; `clusters.spec.js` +1, and the "no location button" assertion inverted.
  - Records: [ADR-013](../../adr/013-mini-app-nearby-clusters.md) (PROPOSED), ADR INDEX (catalog row, R7 row), QUICK-REFERENCE row, Storefront SAD §3, §4 J1, §9, §12, §14.
- **Blockers/Decisions:**
  - Provisional until backend E02-T28 and E19-T12 (neither started).
  - Before release: grant the `getLocation` API permission to the Mini App ID in the Zalo console. A real-device check belongs with the E02-T08 device checks once E19-T12 is built.
  - Backend ADR-054 D9(c) still open (an access token without user-info consent).
  - ADR-013 awaits approval with this review.
- **Next:** user review of the task and ADR-013.

### 2026-12-01 (Session 1, approved)
- **Verified:** user approval of the task and ADR-013, 2026-12-01.
- **Changes:** brief moved to `completed/`; Epic 02 and plan lines ticked; ADR-013 APPROVED, with its INDEX and QUICK-REFERENCE rows and implementation status.
- **Next:** none. The real route and the real-device check wait for backend E02-T28 and E19-T12, with our E02-T08 device checks; the Zalo console `getLocation` permission is needed before release.
