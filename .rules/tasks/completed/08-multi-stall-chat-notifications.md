# Epic 08: Multi-Stall Cart, Chat and Notifications (Option 7)

**Status:** COMPLETE (archived 2026-12-04, autopilot run 22; host e2e of T08, T09 pending). Was: T01, T02, T04 (provisional), T05 done; T03 cancelled (M-A); T06 done (built chat adopted, run 21), T07 done (R41 adopted, run 21). M1–M7 decided by user decision 2026-12-03 (decision 24, [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D4–D7)
**Phase:** F
**Goal and ownership:** shop several stalls, chat with a stall, and be notified, in both apps. Unparked by user decision 2026-12-03 (decision 16, Option 7).
**Reading list:** [ADR-025](../../adr/025-multi-stall-chat-notifications.md); [plan](../../plans/multi-stall-chat-notifications-plan.md); [ADR-001](../../adr/001-storefront-architecture.md) D5, D6, D9; requests `/contracts/backend-requests/MARKET-REQ-2026-12-03-{multi-stall-checkout,buyer-seller-chat,notification-inbox-and-events}.md`.
**Prerequisites and boundaries:** Epic 07 (complete). No merchant screens; no staff review UI.

## Tasks

- [x] E08-T01: a booking push opens the bookings list. [brief](E08-T01-booking-push-opens-bookings.md)
- [x] E08-T02: the cart page lists the carts of every stall, one card and one checkout button each; the header count is the sum (M1 = M-A, ADR-025 D4, D5). [brief](E08-T02-multi-stall-cart-list.md)
- [x] ~~E08-T03: one checkout action for several stalls~~ **cancelled** (M1 = M-A, no batch checkout; R38 not needed).
- [x] E08-T05: notification inbox in both apps and the promotions opt-in (M6, M7; ADR-025 D7; R40). [brief](E08-T05-notification-inbox.md)
- [x] E08-T04: chat on the order detail (M2–M5; ADR-025 D6; R39), built behind a **provisional** mock. [brief](E08-T04-order-chat.md)
- [x] E08-T06: adopt the real R39 chat contract (backend ADR-084, E21-T02; [ADR-026](../../adr/026-built-order-chat-contract.md)) in both apps. [brief](E08-T06-adopt-built-chat.md)
- [x] E08-T07: adopt R41 `GET /me/carts` (ADR-027): restore the buyer's carts on a new device and use the list as the header count fallback. [brief](E08-T07-adopt-open-carts-list.md)
- [x] E08-T08: chat history paging through `meta.cursor` (ADR-028; supersedes in part ADR-026 D2). [brief](E08-T08-chat-history-paging.md)
- [x] E08-T09: e2e for the open-carts restore in both apps (ADR-027). [brief](E08-T09-open-carts-e2e.md)

## Verification Gates
`yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`; e2e host only.

## Notes
- 2026-12-03: created by autopilot run 19; only T01 needed no decision.
- 2026-12-03 (run 20): user decision 24 recorded; T03 cancelled; briefs for T02, T05, T04 staged; host e2e of `786a764` passed.
- 2026-12-04 (run 23): PASSED on host full gate at `1c46717` (orchestrator, 2026-12-04); Epic 08 closed and archived.
