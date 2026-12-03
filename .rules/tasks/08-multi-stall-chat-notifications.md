# Epic 08: Multi-Stall Cart, Chat and Notifications (Option 7)

**Status:** ACTIVE: T01 done; T02..T05 BLOCKED on the OPEN decisions of [ADR-025](../adr/025-multi-stall-chat-notifications.md) §2 (needs user decision) and the three backend requests
**Phase:** F
**Goal and ownership:** shop several stalls, chat with a stall, and be notified, in both apps. Unparked by user decision 2026-12-03 (decision 16, Option 7).
**Reading list:** [ADR-025](../adr/025-multi-stall-chat-notifications.md); [plan](../plans/multi-stall-chat-notifications-plan.md); [ADR-001](../adr/001-storefront-architecture.md) D5, D6, D9; requests `/contracts/backend-requests/MARKET-REQ-2026-12-03-{multi-stall-checkout,buyer-seller-chat,notification-inbox-and-events}.md`.
**Prerequisites and boundaries:** Epic 07 (complete). No merchant screens. Nothing here chooses a product option for the user.

## Tasks

- [x] E08-T01: a booking push opens the bookings list. [brief](completed/E08-T01-booking-push-opens-bookings.md)
- [ ] E08-T02: "Giỏ của tôi" lists the carts of every stall (blocked: M1 = M-A).
- [ ] E08-T03: one checkout action for several stalls (blocked: M1 = M-B, backend request).
- [ ] E08-T04: chat with a stall (blocked: M2–M5, backend request).
- [ ] E08-T05: notification inbox (blocked: M6, M7, backend request).

## Verification Gates
`yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`; e2e host only.

## Notes
- 2026-12-03: created by autopilot run 19; only T01 needed no decision.
