# Plan: Multi-Stall Cart, Chat and Notifications (Option 7)

## 1. Scope & References
- **Owner:** not assigned and autopilot agent
- **Parent Roadmap/Epic:** [tasks/README.md](../tasks/README.md); [Epic 08](../tasks/08-multi-stall-chat-notifications.md)
- **Objective:** let a buyer shop several stalls in one session, talk to a stall in the app, and be told about what matters, on the web and in the Mini App.
- **Boundaries:** `apps/buyer-web`, `apps/buyer-zalo-app`, `packages/shared-logic`, `packages/ui`; no merchant screens (`mnd-admin-webapp`); no money movement.
- **Specs:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) (§5.1 cart, §7 notifications; updated when an option is chosen)
- **ADRs:** [ADR-025](../adr/025-multi-stall-chat-notifications.md) (D1 built, §2 OPEN); [ADR-001](../adr/001-storefront-architecture.md) D5, D6, D9
- **Backend Dependencies:** `MARKET-REQ-2026-12-03-multi-stall-checkout`, `…-buyer-seller-chat`, `…-notification-inbox-and-events` (all open; the first is needed only for M-B/M-C)

## 2. Dependency Graph & Critical Path
- E08-T01 (booking push opens `/bookings`): no dependency. Done.
- E08-T02 (cart list, M-A) ← answer M1 = M-A. No backend request. Next candidate once answered.
- E08-T03 (batch checkout) ← M1 = M-B ← multi-stall checkout request answered and built.
- E08-T04 (chat) ← M2–M5 answered ← chat request answered and built.
- E08-T05 (notification inbox) ← M6, M7 answered ← inbox request answered and built.
- Parallel: E08-T02 is independent of T04 and T05.

## 3. Work Breakdown Structure
### Current Phase: F (Option 7)
- [x] E08-T01: booking push opens the bookings list ([ADR-025](../adr/025-multi-stall-chat-notifications.md) D1)
- [ ] E08-T02: "Giỏ của tôi", the carts of every stall listed together (blocked: M1)
- [ ] E08-T03: one checkout action for several stalls (blocked: M1 = M-B and the backend)
- [ ] E08-T04: chat with a stall (blocked: M2–M5 and the backend)
- [ ] E08-T05: notification inbox (blocked: M6, M7 and the backend)

## 4. Phase Verification Gates
- **Entry Criteria:** Epic 07 complete; ADR-025 approved.
- **Exit Criteria:** every task above approved or explicitly deferred by the user; `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`; host e2e.

## 5. Decisions & Progress
- 2026-12-03 (run 19): plan and ADR-025 written; E08-T01 built; R-requests written; M1–M7 OPEN.
