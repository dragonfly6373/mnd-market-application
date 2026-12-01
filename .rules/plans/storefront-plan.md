# Plan: Customer Storefront

**Status:** APPROVED (2026-11-23). Sequence and gates only; status of record is in the epics.

## 1. Scope & References
- **Owner:** not assigned, and Claude Code
- **Parent Roadmap/Epics:** [tasks/README.md](../tasks/README.md); [Epic 01](../tasks/completed/01-monorepo-foundation.md), [Epic 02](../tasks/02-buyer-journey.md)
- **Objective:** the ADR-001 D1 success criteria: the phase 1 buyer journey on web and Zalo against accepted backend contracts, within the D14 budgets.
- **Boundaries:** this repository only. Backend work is requested through `MARKET-REQ` files, never planned here. Merchant and platform screens are out of scope.
- **Specs:** [Storefront SAD](../specs/02-1_SAD_Storefront.md)
- **ADRs:** [ADR-001](../adr/001-storefront-architecture.md) (APPROVED 2026-11-23)
- **Backend Dependencies:**
  - Accepted, not built: backend E19-T02 (clusters), E19-T04 (listings and stall reads), E07-T18 (VietQR), E07-T19 (stall cart rules).
  - Built: backend `/carts` routes, the `{ data, meta, errors }` envelope.
  - Requested (pending): the five `MARKET-REQ-2026-11-23-*` files (ADR-001 §4), numbered R1–R5 below.

## 2. Dependency Graph & Critical Path

```text
E01-T01 workspace root
  ├─ E01-T02 styles ─────────────┐
  ├─ E01-T03 api-client ─┐       │
  │                      └─ E01-T04 shared-logic
  │                                  ├─ E01-T05 buyer-web shell ──┐
  │                                  └─ E01-T06 buyer-zalo-app shell ┤
  └──────────────────────────────────────────────── E01-T07 foundation gate
                                                                     │
E02-T13 storefront key ── E02-T01 cluster picker ── E02-T02 discovery ── E02-T03 stall ── E02-T04 cart
                                                                                              │
                                           E02-T05 web sign-in ── E02-T06 checkout ── E02-T07 payment
E02-T14 FCP app shell (any time) ───────────────────────────────────────────────────────────┐ │
                                                                         E02-T08 phase 1 gate
Phase C (each waits for its backend tasks): E02-T09 (E02-T25), E02-T10 (E08-T06-B), E02-T11 (E19-T11), E02-T12 (E15-T04, E15-T08)
```

- **Critical path:** E01-T01 → T03 → T04 → T05 → T07 → E02-T01 … T08.
- **External gates:** E02-T08 needs backend E19-T02, E19-T04, E07-T18, E07-T19, E07-T20, E08-T15 and E06-T13 built (R1–R5 accepted 2026-11-23, ADR-003), plus the storefront key per environment and R6 (the Mini App origin). Before that, E02-T01..T07 run on provisional `*.mock.js` adapters (ADR-001 D4) and stop at `ready for review` with the backend dependency recorded.
- **Parallel work:** E01-T02 alongside T03; E01-T05 alongside T06; E02-T05 alongside T01–T04; E02-T14 alongside any Phase B task.

## 3. Work Breakdown Structure

### Phase A: Foundation (no backend dependency)
- [x] E01-T01: Yarn 1 workspace root, `.gitignore`, `local.env.example`, root scripts, and git init. SAD §2.
- [x] E01-T02: `packages/styles`: tokens, mixins, base, self-hosted MDI subset. ADR-001 D12; SAD §11.
- [x] E01-T03: `packages/api-client`: transport, envelope, error kinds, `X-API-Key`, auth hook, mock switch. ADR-001 D4; SAD §9–§10.
- [x] E01-T04: `packages/shared-logic`: Zustand stores, query client and keys, VND formatter, time slots. ADR-001 D5, D11; SAD §5.
- [x] E01-T05: `apps/buyer-web` shell: Vite, router, layout, shared states, dialog. ADR-001 D3; SAD §3.
- [x] E01-T06: `apps/buyer-zalo-app` shell: ZMP project, router, layout. ADR-001 D3; SAD §3.
- [x] E01-T07: Foundation gate: lint, test, build in all workspaces; dependency-direction test; budget baseline. ADR-001 D14; SAD §2, §13.

### Phase B: Buyer journey, phase 1 (mocks first, real contracts at the gate)
- [x] E02-T13: Single storefront key and API base configuration (ADR-003 D2, D3).
- [x] E02-T01: Cluster picker (J1).
- [x] E02-T02: Home discovery and listings (J2).
- [x] E02-T03: Stall detail (J3, without contact).
- [x] E02-T04: Cart and stall-switch dialog (J4).
- [x] E02-T05: Web Google sign-in at checkout (J8 web; ADR-003 D4).
- [x] E02-T06: Checkout with sign-in and order completion (J5; ADR-003 D5).
- [x] E02-T07: Payment instructions (J6).
- [x] E02-T14: First paint from the HTML (ADR-001 D14; SAD §13 baseline).
- [x] E02-T20: Home category row without layout shift (J2 follow-up from E02-T14; SAD §13).
- [x] E02-T21: Loading icon without a glyph shift (E02-T20 follow-up; ADR-010 D4; SAD §13).
- [x] E02-T22: Align J1–J3 with the built backend contracts (E19-T02, E19-T04; SAD §9).
- [x] E02-T23: Align the cart with the built cart read (E07-T21, ADR-056; SAD §9; ADR-011).
- [ ] E02-T08: Phase 1 acceptance gate (web J1–J6, Mini App J1–J4).

### Phase C: Waits for backend tasks (briefs written when the phase opens)
- [x] E02-T09: Zalo Mini App sign-in and Mini App checkout (backend E02-T25, E06-T13; R6; ADR-012; behind a provisional mock).
- [x] E02-T10: My orders and buyer status wording (backend E08-T06-B).
- [x] E02-T29: My orders in the Mini App (E02-T10's shared code; ADR-003 D5).
- [x] E02-T11: Contact via Zalo (backend E19-T11).
- [ ] E02-T12: Order notifications by Web Push on the web (backend E15-T04, E15-T08, E08-T16).
- [x] E02-T15: Mini App clusters nearest first from a Zalo location token (backend E02-T28, E19-T12; ADR-054). Added 2026-11-24.

## 4. Phase Verification Gates
- **Phase A entry:** ADR-001 approved (done). **Exit:** `yarn lint`, `yarn test`, `yarn build` pass at the root; the dependency-direction test passes; `buyer-web` and `buyer-zalo-app` build and open with an empty home screen; bundle sizes recorded.
- **Phase B entry:** Phase A exit (met 2026-11-23). **Exit (E02-T08):** J1–J6 work on the web and J1–J4 in the Zalo Mini App against the real backend (mocks off); D6 dialog verified; D14 budgets measured and met, or recorded as failing with a follow-up task; the Mini App origin confirmed on a device.
- **Phase C entry:** Phase B exit, or per task the named backend tasks built (requests accepted 2026-11-23, ADR-003).

## 5. Decisions & Progress
- 2026-11-23: plan proposed after ADR-001 approval, and approved by the user the same day with Epics 01 and 02. Request IDs: R1 storefront-client-registration, R2 zalo-mini-app-sign-in, R3 buyer-order-history, R4 order-status-notifications, R5 stall-zalo-contact.
- 2026-11-23: Phase A exit met with E01-T07, except that the D14 FCP budget is recorded as failing (1,784 ms), so E02-T14 is added. [ADR-003](../adr/003-backend-storefront-contracts.md) adopts backend ADR-048–050: E02-T13 is added, and E02-T01 and T04–T12 are rescoped. Revision approved by the user 2026-11-23.
