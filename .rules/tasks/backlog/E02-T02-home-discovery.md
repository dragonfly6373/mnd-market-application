# E02-T02 Home Discovery and Listings (J2)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D11; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J2, §5.2, §5.3
- **Backend Contracts:** `GET /local-market/clusters/{clusterId}/listings` ([Local Market SAD §8](../../backend-api/specs/02-14_SAD_Local_Market.md); backend E19-T04), approved, not built: provisional mock
- **Prerequisites:** E02-T01
- **Status:** backlog

## Objective
Home for the selected cluster: the time-slot heading and default chip (`getTimeSlot`, Asia/Ho_Chi_Minh), category chips, search `q`, `at=HH:mm`, fulfillment filter, and paginated listing cards with VND prices (`formatVnd`). Excludes stall detail.

## Acceptance Criteria
- [ ] Each time slot and its boundary minutes select the right default chip (tested with a fixed clock)
- [ ] Filters and search update the query and the URL (web) without duplicate requests; pagination loads the next page
- [ ] Loading, empty, error, and offline states; listing images have alt text or are decorative; axe clean; 360 px on both apps
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [ ] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
