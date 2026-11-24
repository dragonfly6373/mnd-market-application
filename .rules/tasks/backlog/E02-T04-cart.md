# E02-T04 Cart and Stall-Switch Dialog (J4)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D5, D6; [ADR-003](../../adr/003-backend-storefront-contracts.md) D2; [ADR-004](../../adr/004-web-sign-in-session.md) D7 (guest cart claim); [SAD](../../specs/02-1_SAD_Storefront.md) §4 J4, §5, §6
- **Backend Contracts:** `/carts` routes (built; guest carts with `X-Cart-Token`); guest cart claim `POST /carts/{cartId}/claim` (built, backend E07-T05); stall cart rules backend E07-T19 (approved, not built; [backend ADR-048](../../backend-api/adr/048-market-buyer-storefront-client.md) D7)
- **Prerequisites:** E02-T03
- **Status:** backlog

## Objective
Guest and customer carts per stall, created in the selected cluster's `salesChannelId`; add, change quantity, remove; totals only from the backend; the ADR-001 D6 stall-switch dialog through `useConfirm` (`@mnd-market/ui`) with `needsStallSwitchConfirmation`. Cart IDs and the guest cart token kept per SAD §5.1/§12. When the session's `customerId` becomes available (E02-T05), claim each guest cart held (ADR-004 D7). Excludes checkout.

## Acceptance Criteria
- [ ] The client never sends a price; every displayed amount comes from the latest backend cart
- [ ] D6: adding from another stall with lines opens the dialog; Keep (initial focus), Escape, and backdrop change nothing; Start a new cart forgets the old cart and adds the item (unit and e2e)
- [ ] Signing in claims the guest carts held: the claimed or merged cart replaces the guest cart's ID, and the guest token is forgotten (unit test)
- [ ] Backend refusals (stall closed, out of stock) show by error kind; offline keeps the last cart read-only
- [ ] axe clean; 360 px on both apps
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [ ] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
