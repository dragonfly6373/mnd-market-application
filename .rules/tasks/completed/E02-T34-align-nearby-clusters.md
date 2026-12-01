# E02-T34 Align the Mini App nearby clusters with the built route

## Metadata
- **Owner:** not assigned, and Claude Code (autopilot run 2, 2026-12-01)
- **Branch:** sandbox/main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-013](../../adr/013-mini-app-nearby-clusters.md) D3, D5, D6; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §3, §4 J1, §9
- **Backend Contracts:** backend ADR-054 D1, D5, D7; built `NearbyClustersRequest`, `StorefrontClusterController`, `ClusterNearbyService`, `ZaloMiniAppService.resolveLocation`, `HttpZaloMiniAppClient` (backend E02-T28, E19-T12)
- **Prerequisites:** E02-T15 (approved); backend E02-T28 and E19-T12 built on the backend `sandbox/main`
- **Status:** approved (autopilot, 2026-12-01)

## Objective
Compare `fetchNearbyClusters()`, `locateNearbyClusters()` and the route mock with the built route; drop the provisional marks. Excluded: the live Zalo location check and the `getLocation` permission in the Zalo console (host-only).

## Acceptance Criteria
- [x] The request is exactly `{zaloAccessToken, zaloLocationToken}` (unchanged; built `NearbyClustersRequest` has the same two fields, 4096 limit)
- [x] The mock answers the built shape: the same clusters without `distanceM`, each keeping its own coordinates; `422` and `503` with the name in `reason` (tests)
- [x] Every failure still ends in the list by name (the client reads no code or reason); the picker tests pass
- [x] Platform coverage: Mini App only; web picker unchanged
- [x] `yarn lint`, `yarn test` pass; the rest at the end of the batch
- [x] The tokens and the buyer's position are never kept (unchanged)

## Implementation Steps
- [x] Read the built controller, service, request, and Zalo client
- [x] Hypothesis: the request matches; the response and error shapes differ. Check: compare the mock with `StorefrontCluster` and the exceptions. Found: coordinates stay, `reason` carries the names
- [x] Align mock, test, comments, SAD §3 and §9, INDEX correction note

## Session Notes & Progress Ledger
### 2026-12-01 (Session 1)
- **Verified:** `yarn vitest run packages/shared-logic/src/clusters apps/buyer-zalo-app`: 73 passed. Full run in the final gate of the batch.
- **References Consulted:** backend ADR-054, the contract note, the controller, service and DTOs named above.
- **Changes:** `clusters.mock.js`, `clusters.js` (comment), `clusters.test.js`, SAD, ADR INDEX correction note, roadmap.
- **Blockers/Decisions:** the backend ADR-054 D1 text says "no coordinates", but the built response keeps the clusters' own coordinates (the buyer's are never returned); the built behavior is taken as the contract and the difference is noted in the INDEX. No request: no client impact.
- **Next:** E02-T35.
