# E02-T06 Checkout (J5)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D5, D8; [ADR-003](../../adr/003-backend-storefront-contracts.md) D4, D5; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J5, §7
- **Backend Contracts:** `/carts/{cartId}/checkout`, `/checkout/authorize` (built); stall rules and `403 signInRequired` backend E07-T19; `vietqr_direct` E07-T18; completion route E07-T20 ([backend ADR-048](../../backend-api/adr/048-market-buyer-storefront-client.md) D7, D11); all approved, not built
- **Prerequisites:** E02-T04, E02-T05
- **Status:** backlog

## Objective
Checkout on the web (the Mini App follows in E02-T09): fulfillment mode, cluster delivery address (block and unit) or pickup, payment method from what the backend offers (`cod`, `vietqr_direct`), note; `signInRequired` starts sign-in and retries; checkout, authorize, then the completion route returns the order ID and opens payment instructions. The address is sent to the backend and kept only in the query cache (SAD §12).

## Acceptance Criteria
- [ ] Form validation shows backend field errors by `field`; double submission is impossible
- [ ] `403 signInRequired` → sign-in → retry lands back on the filled form
- [ ] Completion is idempotent from the client side: a retry after a network error does not create a second order (uses the backend's replay behaviour from E07-T20)
- [ ] axe clean; 360 px
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [ ] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
