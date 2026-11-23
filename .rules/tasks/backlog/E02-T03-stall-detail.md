# E02-T03 Stall Detail (J3)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D9; [ADR-003](../../adr/003-backend-storefront-contracts.md) D6; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J3, §8
- **Backend Contracts:** `GET /local-market/stalls/{stallId}` ([Local Market SAD §8](../../backend-api/specs/02-14_SAD_Local_Market.md); backend E19-T04), approved, not built: provisional mock
- **Prerequisites:** E02-T02
- **Status:** backlog

## Objective
Stall screen: name, public location label (block and unit), today's hours, operating now, fulfillment modes, and products with add-to-cart entry points (wired in E02-T04). No phone ever; the Zalo contact element comes in E02-T11, so a `contact` field in the response is ignored here.

## Acceptance Criteria
- [ ] A stall that is not operating shows its hours and disables ordering with a reason
- [ ] A test proves no phone-like value and no `zaloUserId` from the mock is rendered or logged
- [ ] Loading, not-found, and error states; axe clean; 360 px on both apps
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [ ] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
