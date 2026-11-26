# E02-T16 Delivery-Area Badge on the Stall Page

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md); plan [stall-profile-plan](../../plans/stall-profile-plan.md)
- **Specs & ADRs:** [ADR-008](../../adr/008-stall-profile-capabilities.md) D1, D5 (approved 2026-11-25); [SAD](../../specs/02-1_SAD_Storefront.md) §4 J3
- **Backend Contracts:** `GET /local-market/stalls/{stallId}` with `fulfillmentModes` and `clusterId` ([backend ADR-051](../../backend-api/adr/051-stall-menu-listing-filter.md) D5; E19-T04, approved, not built; provisional stall mock); `GET /local-market/clusters/{clusterId}` for the cluster name (E19-T02, approved, not built; provisional cluster mock). No new backend change.
- **Prerequisites:** E02-T03 (approved 2026-11-23); ADR-008 (approved 2026-11-25)
- **Status:** approved (2026-11-26)

## Objective
On the stall page of both apps, a stall that offers `SELF_DELIVERY` shows its mode as "Giao trong <cluster name>" (icon `map-marker-radius`) instead of "Giao tận nơi". The cluster is the one the profile names (`clusterId`). The selected cluster's name is used when it is the same cluster, otherwise the cluster read. While no name is known, the label stays "Giao tận nơi". Pickup stays "Tự đến lấy". Excludes dine-in and the delivery note (E02-T17) and photos (E02-T18).

## Acceptance Criteria
- [x] `StallHeader` shows "Giao trong Ehome 3" for a self-delivering mock stall, and "Giao tận nơi" while no cluster name is known (unit tests in `ui`)
- [x] The name comes from the profile's cluster, not the selected one, when they differ (a direct link to a stall in another cluster)
- [x] Web and Mini App stall pages, at 360 px and on desktop, axe clean with colour contrast
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass
- [x] No new personal data; no merchant phone or Zalo ID outside the query cache

## Implementation Steps
- [x] Read ADR-008 D1, SAD §4 J3, `Stall.jsx`, `useStallDetail`, and the cluster read in `shared-logic`
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; update SAD §4 J3

## Session Notes & Progress Ledger
### 2026-11-25 (Session 1)
- **Verified:**
  - Prerequisites: E02-T03 approved 2026-11-23 (`0261e1d`); ADR-008 approved 2026-11-25 (`c0b7f5a`); E02-T07 approved 2026-11-25 and closed (close-out uncommitted, goes into this task's first commit).
  - Backend: `GET /local-market/stalls/{stallId}` (E19-T04) and `GET /local-market/clusters/{clusterId}` (E19-T02) are approved and not built, so the provisional mocks are used. No backend change is needed (ADR-008 D1). R14–R16 are pending and do not concern this task.
  - Code: `StallHeader` labels `SELF_DELIVERY` "Giao tận nơi" (`packages/ui/src/components/Stall.jsx`). `useStallDetail` has the profile's `clusterId`. `fetchCluster` and `clusterKeys.detail(id)` exist, and `useSelectedClusterCheck` already caches the selected cluster under that key.
  - `git status`: only the E02-T07 close-out, the input removals, and this activation.
- **References Consulted:** ADR-008 D1, D5; SAD §4 J3; backend ADR-051 D5; `stalls.js`, `clusters.js`, `Stall.jsx`, both apps' `StallPage.jsx`.
- **Changes:** activated the brief (`git mv` from `backlog/`).
- **Blockers/Decisions:** none.
- **Next:** after approval of the startup statement, add `useCluster(clusterId)` and `clusterName` from `useStallDetail`, then the `StallHeader` `clusterName` prop, then both stall pages and their tests.

### 2026-11-25 (Session 2)
- **Hypothesis:** the stall page knows its own cluster from the profile. Using the selected cluster's name when it is the same cluster, and a cluster read otherwise, labels self-delivery correctly with no extra request in the common case.
  - **Discriminating check:** a stall in another cluster (Sunview Town, opened while Ehome 3 is selected), with the cluster read held. The label stays "Giao tận nơi" until the read returns, then names Sunview Town, not Ehome 3.
- **Verified:**
  - `yarn lint` is clean.
  - `yarn test`: 41 files, 350 tests (348 before).
  - `yarn check:deps` is OK.
  - `yarn build` passes for both apps, with no mock data in `dist/` or `www/`.
  - `test:e2e`: buyer-web 40/40; buyer-zalo-app 14/14 (13 before; new: Chè Cô Tư at 21:15 lists "Tự đến lấy" and "Giao trong Ehome 3" at 360 px, axe clean, no horizontal overflow). The web stall check now asserts "Giao trong Ehome 3" for Cơm Nhà Lan at phone-360 and desktop.
  - The web stall test shows that the only cluster read is the app shell's check of the selected cluster (no added request).
  - Mutations, each caught and then reverted:
    - M1, the selected cluster's name used for any stall: 1 failure;
    - M2, "Giao trong" without a known name: 2 failures.
- **References Consulted:** ADR-008 D1; SAD §4 J3, §5.4; `clusters.js` (`fetchCluster`, `useSelectedClusterCheck`); `stalls.js`; `Stall.jsx`.
- **Changes:**
  - `shared-logic`: `clusters/clusters.js` `useCluster(clusterId)` (exported); `stalls/stalls.js` `useStallDetail` returns `stall.clusterName`.
  - `ui`: `components/Stall.jsx` `StallHeader({ clusterName })`.
  - Both apps: `pages/StallPage.jsx` passes `clusterName`.
  - Tests: `Stall.test.jsx`, `buyer-web` `StallPage.test.jsx` (selected cluster, other cluster), `buyer-web/e2e/stall.spec.js`, `buyer-zalo-app/e2e/stall.spec.js`.
  - Records: SAD §4 J3, §5.4; `adr/INDEX.md`; epic.
  - This commit also carries the E02-T07 close-out and the removal of the two processed inputs.
- **Blockers/Decisions:** none. Local choice: the Mini App check opens Chè Cô Tư by URL, since at 21:15 it is not on the first page of the home listings.
- **Next:** user review.

### 2026-11-26 (Close)
- **Approved** by the user on 2026-11-26 (commit `2ca3452`). Closed per RULES §12; the close-out goes into E02-T14's first commit.
