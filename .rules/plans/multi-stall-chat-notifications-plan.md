# Plan: Multi-Stall Cart, Chat and Notifications (Option 7)

## 1. Scope & References
- **Owner:** not assigned and autopilot agent
- **Parent Roadmap/Epic:** [tasks/README.md](../tasks/README.md); [Epic 08](../tasks/completed/08-multi-stall-chat-notifications.md)
- **Objective:** let a buyer shop several stalls in one session, talk to a stall in the app, and be told about what matters, on the web and in the Mini App.
- **Boundaries:** `apps/buyer-web`, `apps/buyer-zalo-app`, `packages/shared-logic`, `packages/ui`; no merchant screens (`mnd-admin-webapp`); no money movement.
- **Specs:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) (§5.1 cart, §7 notifications; updated when an option is chosen)
- **ADRs:** [ADR-025](../adr/025-multi-stall-chat-notifications.md) (D1 built, §2 OPEN); [ADR-001](../adr/001-storefront-architecture.md) D5, D6, D9
- **Backend Dependencies:** `MARKET-REQ-2026-12-03-multi-stall-checkout`, `…-buyer-seller-chat`, `…-notification-inbox-and-events` (R38 not needed after decision 24; R39 and R40 approved and built by the backend, store-api run 29)

## 2. Dependency Graph & Critical Path
- E08-T01 (booking push opens `/bookings`): done.
- E08-T02 (cart list, M-A, ADR-025 D4): no backend dependency beyond one possible small read request (open carts list). Starts first.
- E08-T05 (inbox, M6–M7) ← R40 (backend ADR-085) and E08-T04 (chat, M2–M5) ← R39 (backend ADR-084): provisional mock until committed.
- E08-T03 cancelled (M-A). T02, T05, T04 are independent.

## 3. Work Breakdown Structure
### Current Phase: F (Option 7)
- [x] E08-T01: booking push opens the bookings list ([ADR-025](../adr/025-multi-stall-chat-notifications.md) D1)
- [x] E08-T02: the carts of every stall listed together on the cart page (D4, D5)
- [x] E08-T03: cancelled (M1 = M-A)
- [x] E08-T05: notification inbox and promotions opt-in (D7)
- [x] E08-T04: chat on the order detail (D6), provisional mock
- [x] E08-T06: adopt the real R39 chat contract (backend ADR-084; ADR-026)
- [x] E08-T07: adopt R41 `GET /me/carts` (ADR-027)
- [x] E08-T08: chat history paging (ADR-028)
- [x] E08-T09: e2e for the open-carts restore (ADR-027)

## 4. Phase Verification Gates
- **Entry Criteria:** Epic 07 complete; ADR-025 approved.
- **Exit Criteria:** every task above approved or explicitly deferred by the user; `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`; host e2e.

## 5. Decisions & Progress
- 2026-12-03 (run 19): plan and ADR-025 written; E08-T01 built; R-requests written; M1–M7 OPEN.
- 2026-12-03 (run 20): user decision 2026-12-03 (decision 24) approves M1–M7 as recommended; T03 cancelled; T02, T05, T04 staged.
- 2026-12-03 (run 20): T02, T05 built; T04 built behind a provisional mock; T06 added.
- 2026-12-04 (run 22): T08 (chat history paging, ADR-028) and T09 (open-carts e2e) built; Epic 08 closed and archived; host full gate then host e2e of the two new specs.
