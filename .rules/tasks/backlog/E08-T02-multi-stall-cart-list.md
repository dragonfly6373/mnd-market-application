# E08-T02 Multi-stall cart list (M-A)

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/08-multi-stall-chat-notifications.md](../08-multi-stall-chat-notifications.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D4, D5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §5.1
- **Backend Contracts:** none for the list (each cart read by `GET /carts/{cartId}`); a small open-carts read request if no route lists them
- **Prerequisites:** Epic 07 complete; user decision 2026-12-03 (decision 24)
- **Status:** backlog

## Objective
Both apps: adding a product from another stall keeps existing carts; "Giỏ của tôi" lists one card per stall with its own subtotal and own checkout button; the header cart count is the sum of quantities over all carts. Excludes batch checkout, price merging.

## Acceptance Criteria
- [ ] Another stall's add keeps the first cart (no dialog).
- [ ] One card per stall, own subtotal, own "Đặt hàng"; header count is the sum.
- [ ] Empty, error states; web and Mini App at phone width.
- [ ] Lint, deps, touched tests, build. No secrets or prices kept in client stores.

## Implementation Steps
- [ ] Read the cited contract and the nearest owning code and test.
- [ ] Implement the smallest slice and run focused validation.
- [ ] Run the scoped gates (lint, check:deps, touched vitest files, build, `npx playwright test --list`); e2e is host only.

## Session Notes & Progress Ledger
