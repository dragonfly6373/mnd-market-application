# E02-T07 Payment Instructions (J6)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D8; [ADR-003](../../adr/003-backend-storefront-contracts.md) D5; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J6, §7
- **Backend Contracts:** `GET /orders/{orderId}/payment-instructions` (backend ADR-047 D7; E07-T18, E08-T15), approved, not built
- **Prerequisites:** E02-T06
- **Status:** backlog

## Objective
For an order ID: the backend's VietQR image, amount, and transfer reference exactly as received, a copy action for the reference, and the "the stall confirms receipt" message; cash instructions for `cod`. No "I have paid" button. Excludes order history (E02-T10).

## Acceptance Criteria
- [ ] The QR and reference are displayed unmodified (test compares against the mock payload)
- [ ] Copy works with a screen-reader announcement and a fallback when the clipboard is unavailable
- [ ] axe clean with colour contrast in the browser check; 360 px
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [ ] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
