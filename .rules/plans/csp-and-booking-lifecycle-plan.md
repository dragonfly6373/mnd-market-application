# Plan: Web Security Headers and Buyer Booking Lifecycle

## 1. Scope & References
- **Owner:** not assigned and autopilot agent
- **Parent Roadmap/Epic:** [tasks/README.md](../tasks/README.md); Epic 06 (security headers) and Epic 07 (booking lifecycle)
- **Objective:** (1) a Content-Security-Policy and transport headers for the `buyer-web` image, proved by an e2e with no violation; (2) the buyer's self-cancel, reschedule, waitlist and reminder preferences on "Lịch đặt của tôi", on a provisional mock of one backend request.
- **Boundaries:** `apps/buyer-web` image (nginx, build), both apps' booking screens, `shared-logic` and `api-client` booking adapters. Excluded: the Mini App host's own CSP (Zalo controls it), TLS termination itself (deployment), banking-app buttons, listing rating, time-aware ranking, Mini App `Origin` check, and the multi-stall cart, chat and notifications (staged for after Epic 07).
- **Authority:** **user decision 2026-12-03** (decision 16): unpark Option 5 (booking lifecycle) and Option 1 (CSP and TLS); Options 2, 3, 4, 6 stay parked; Option 7 is staged and starts only after Epic 07 completes.
- **ADRs:** [ADR-022](../adr/022-web-csp-and-transport-headers.md), [ADR-023](../adr/023-booking-buyer-lifecycle.md) (PROPOSED then approved by autopilot; policy values OPEN)
- **Backend Dependencies:** backend ADR-043 D7/D9 (amended by decision 16), ADR-077, ADR-078; open request `MARKET-REQ-2026-12-03-booking-buyer-lifecycle` (R36).

## 2. Dependency Graph & Critical Path
- Epic 06 is independent of Epic 07 and goes first (foundational). E06-T01 needs the nginx config and the built `dist`.
- Epic 07: ADR-023 and R36 → E07-T01 adapters and mock → E07-T02 cancel → E07-T03 reschedule → E07-T04 waitlist → E07-T05 reminder preferences → E07-T06 gate. T02..T05 are parallelizable after T01 but done in order.
- R36 was an external prerequisite: built by the backend (ADR-082) 2026-12-03 and adopted by E07-T07.

## 3. Work Breakdown Structure
- [ ] E06-T01: CSP and transport headers for the web image, e2e without violation
- [x] E07-T07 adopt the built R36 (ADR-024)
- [x] E07-T01..T06 (see Epic 07; host e2e PASSED at 70d60ce (orchestrator, 2026-12-03))

## 4. Phase Verification Gates
- **Entry Criteria:** E04-T08 host e2e passed at 76925ea.
- **Exit Criteria:** `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list`; e2e host-only; every OPEN policy has a single config home.

## 5. Decisions & Progress
- 2026-12-03: plan written by autopilot run 18 after decision 16; Epics 06 and 07 delivered the same day (R36 not built then). 2026-12-03 (run 19): host e2e PASSED at 70d60ce (orchestrator); P1–P5 decided by user decision 2026-12-03 (16a, all approved as the defaults); backend run 25 built R36 (backend ADR-082), adopted by E07-T07. Option 7 is unparked after it.
