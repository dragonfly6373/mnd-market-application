# E02-T16 Delivery-Area Badge on the Stall Page

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md); plan [stall-profile-plan](../../plans/stall-profile-plan.md)
- **Specs & ADRs:** [ADR-008](../../adr/008-stall-profile-capabilities.md) D1, D5 (approved 2026-11-25); [SAD](../../specs/02-1_SAD_Storefront.md) §4 J3
- **Backend Contracts:** `GET /local-market/stalls/{stallId}` with `fulfillmentModes` and `clusterId` ([backend ADR-051](../../backend-api/adr/051-stall-menu-listing-filter.md) D5; E19-T04, approved, not built; provisional stall mock); `GET /local-market/clusters/{clusterId}` for the cluster name (E19-T02, approved, not built; provisional cluster mock). No new backend change.
- **Prerequisites:** E02-T03 (approved 2026-11-23); ADR-008 (approved 2026-11-25)
- **Status:** backlog

## Objective
On the stall page of both apps, a stall that offers `SELF_DELIVERY` shows its mode as "Giao trong <cluster name>" (icon `map-marker-radius`) instead of "Giao tận nơi". The cluster is the one the profile names (`clusterId`). The selected cluster's name is used when it is the same cluster, otherwise the cluster read. While no name is known, the label stays "Giao tận nơi". Pickup stays "Tự đến lấy". Excludes dine-in and the delivery note (E02-T17) and photos (E02-T18).

## Acceptance Criteria
- [ ] `StallHeader` shows "Giao trong Ehome 3" for a self-delivering mock stall, and "Giao tận nơi" while no cluster name is known (unit tests in `ui`)
- [ ] The name comes from the profile's cluster, not the selected one, when they differ (a direct link to a stall in another cluster)
- [ ] Web and Mini App stall pages, at 360 px and on desktop, axe clean with colour contrast
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass
- [ ] No new personal data; no merchant phone or Zalo ID outside the query cache

## Implementation Steps
- [ ] Read ADR-008 D1, SAD §4 J3, `Stall.jsx`, `useStallDetail`, and the cluster read in `shared-logic`
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; update SAD §4 J3

## Session Notes & Progress Ledger
_No sessions yet._
