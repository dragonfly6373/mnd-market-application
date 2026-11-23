# E02-T01 Cluster Picker (J1)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D4; [ADR-003](../../adr/003-backend-storefront-contracts.md) D2; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J1, §5.1, §10
- **Backend Contracts:** `GET /local-market/clusters?lat=&lng=` ([Local Market SAD §8](../../backend-api/specs/02-14_SAD_Local_Market.md); backend E19-T02, E19-T04; [backend ADR-048](../../backend-api/adr/048-market-buyer-storefront-client.md) D2), approved, not built: provisional `clusters.mock.js`
- **Prerequisites:** E02-T13
- **Status:** backlog

## Objective
Both apps: a cluster picker shown when no cluster is selected, listing clusters nearest first when the buyer allows location (browser geolocation on the web, the platform API in the Mini App), alphabetical otherwise; selecting one persists `{id, name, salesChannelId, regionId}` and opens home; the current cluster can be changed from the shell. Query keys from `createQueryKeys('cluster')`. Excludes listings (E02-T02).

## Acceptance Criteria
- [ ] Loading, empty (no cluster reachable), error by kind, and denied-location states, each tested
- [ ] Selection persists across reload (web) and restart (Mini App storage fallback), and a cluster that later returns `404` clears the selection with a message
- [ ] Keyboard and screen-reader use: the list is navigable, the selected cluster is announced; axe clean; 360 px without horizontal scroll on both apps
- [ ] The provisional mock matches backend ADR-048 D2 fields and is used only when `VITE_USE_MOCKS=true` in development
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [ ] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
