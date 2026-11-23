# Plan: Customer Storefront

**Status:** APPROVED (2026-11-23). Sequence and gates only; status of record is in the epics.

## 1. Scope & References
- **Owner:** not assigned, and Claude Code
- **Parent Roadmap/Epics:** [tasks/README.md](../tasks/README.md); [Epic 01](../tasks/01-monorepo-foundation.md), [Epic 02](../tasks/02-buyer-journey.md)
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
E02-T01 cluster picker ── E02-T02 discovery ── E02-T03 stall ── E02-T04 cart
                                                                     │
                                  E02-T05 web sign-in ── E02-T06 checkout ── E02-T07 payment
                                                                     │
                                                         E02-T08 phase 1 gate
Phase 2 (each blocked on one request): E02-T09 (R2), E02-T10 (R3), E02-T11 (R5), E02-T12 (R4)
```

- **Critical path:** E01-T01 → T03 → T04 → T05 → T07 → E02-T01 … T08.
- **External gates:** E02-T08 needs R1 accepted and backend E19-T04, E07-T18, E07-T19 built. Before that, E02-T01..T07 run on provisional `*.mock.js` adapters (ADR-001 D4) and stop at `ready for review` with the backend dependency recorded.
- **Parallel work:** E01-T02 alongside T03; E01-T05 alongside T06; E02-T05 alongside T01–T04.

## 3. Work Breakdown Structure

### Phase A: Foundation (no backend dependency)
- [x] E01-T01: Yarn 1 workspace root, `.gitignore`, `local.env.example`, root scripts, and git init. SAD §2.
- [x] E01-T02: `packages/styles`: tokens, mixins, base, self-hosted MDI subset. ADR-001 D12; SAD §11.
- [x] E01-T03: `packages/api-client`: transport, envelope, error kinds, `X-API-Key`, auth hook, mock switch. ADR-001 D4; SAD §9–§10.
- [x] E01-T04: `packages/shared-logic`: Zustand stores, query client and keys, VND formatter, time slots. ADR-001 D5, D11; SAD §5.
- [x] E01-T05: `apps/buyer-web` shell: Vite, router, layout, shared states, dialog. ADR-001 D3; SAD §3.
- [x] E01-T06: `apps/buyer-zalo-app` shell: ZMP project, router, layout. ADR-001 D3; SAD §3.
- [ ] E01-T07: Foundation gate: lint, test, build in all workspaces; dependency-direction test; budget baseline. ADR-001 D14; SAD §2, §13.

### Phase B: Buyer journey, phase 1 (mocks first, real contracts at the gate)
- [ ] E02-T01: Cluster picker (J1).
- [ ] E02-T02: Home discovery and listings (J2).
- [ ] E02-T03: Stall detail (J3, without contact).
- [ ] E02-T04: Cart and stall-switch dialog (J4).
- [ ] E02-T05: Web Google sign-in (J8 web).
- [ ] E02-T06: Checkout (J5).
- [ ] E02-T07: Payment instructions (J6).
- [ ] E02-T08: Phase 1 acceptance gate on both platforms.

### Phase C: Blocked on backend requests (briefs written when each request is accepted)
- [ ] E02-T09: Zalo Mini App sign-in (R2).
- [ ] E02-T10: My orders and buyer status wording (R3).
- [ ] E02-T11: Contact via Zalo (R5).
- [ ] E02-T12: Order notifications, web push and Zalo (R4).

## 4. Phase Verification Gates
- **Phase A entry:** ADR-001 approved (done). **Exit:** `yarn lint`, `yarn test`, `yarn build` pass at the root; the dependency-direction test passes; `buyer-web` and `buyer-zalo-app` build and open with an empty home screen; bundle sizes recorded.
- **Phase B entry:** Phase A exit. **Exit (E02-T08):** J1–J6 work on web and in the Zalo Mini App against the real backend (mocks off); D6 dialog verified; D14 budgets measured and met, or recorded as failing with a follow-up task.
- **Phase C entry:** per task, the matching request accepted and its backend contract built.

## 5. Decisions & Progress
- 2026-11-23: plan proposed after ADR-001 approval, and approved by the user the same day with Epics 01 and 02. Request IDs: R1 storefront-client-registration, R2 zalo-mini-app-sign-in, R3 buyer-order-history, R4 order-status-notifications, R5 stall-zalo-contact.
