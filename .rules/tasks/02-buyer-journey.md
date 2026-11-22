# Epic 02: Buyer Journey

**Status:** APPROVED (2026-11-23).
**Goal:** the ADR-001 D1 success criteria: the phase 1 buyer journey on web and Zalo against accepted backend contracts (Phase B), then the request-dependent features (Phase C).
**Ownership:** `apps/buyer-web`, `apps/buyer-zalo-app`, and feature code in `packages/api-client` and `packages/shared-logic`.

## Reading List
- [ADR-001](../adr/001-storefront-architecture.md) D4–D11, D14
- [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4–§10
- [Plan](../plans/storefront-plan.md) Phases B and C
- Backend: [Local Market SAD §8](../backend-api/specs/02-14_SAD_Local_Market.md), [backend ADR-047](../backend-api/adr/047-local-market-residential-mvp.md)

## Prerequisites and Boundaries
- Prerequisite: Epic 01 complete.
- Until a backend contract is accepted and built, a task uses a provisional `*.mock.js` adapter and can reach `ready for review` only with the dependency recorded. E02-T08 requires the real contracts.
- Phase C task briefs are written only when their request is accepted.

## Tasks

### Phase B
- [ ] **E02-T01: Cluster picker (J1).** List clusters nearest first, optional location permission, persist the selection and its publishable key. Backend: E19-T02, E19-T04, R1.
- [ ] **E02-T02: Home discovery and listings (J2).** Time-slot heading and default chip, category chips, search `q`, `at=HH:mm`, fulfillment filter, paginated listings. Backend: E19-T04.
- [ ] **E02-T03: Stall detail (J3).** Name, location label, today's hours, operating now, fulfillment modes, products; no phone and no contact button yet. Backend: E19-T04.
- [ ] **E02-T04: Cart and stall-switch dialog (J4).** Guest and customer carts per stall, add, change quantity, remove, backend totals, the D6 dialog. Backend: `/carts` (built), E07-T19.
- [ ] **E02-T05: Web Google sign-in (J8 web).** OIDC sign-in, in-memory session, guest cart claim after sign-in. Backend: OIDC provider configuration.
- [ ] **E02-T06: Checkout (J5).** Fulfillment mode, cluster delivery address (block and unit) or pickup, payment method `cod` or `vietqr_direct`, note, checkout and authorize. Backend: E07-T18, E07-T19.
- [ ] **E02-T07: Payment instructions (J6).** Backend QR, amount, reference with copy, "the stall confirms" message; cash instructions. Backend: E07-T18.
- [ ] **E02-T08: Phase 1 acceptance gate.** J1–J6 on both platforms against the real backend with mocks off; D6 dialog; D14 budgets measured.

### Phase C (blocked on backend requests)
- [ ] **E02-T09: Zalo Mini App sign-in.** Blocked on R2.
- [ ] **E02-T10: My orders and buyer status wording (J7).** Blocked on R3.
- [ ] **E02-T11: Contact via Zalo.** Blocked on R5.
- [ ] **E02-T12: Order notifications by web push and Zalo.** Blocked on R4.

## Verification Gates
- Each task: lint, test, build; UI checked at phone width; Mini App checked in the Zalo simulator or a device when it changes.
- E02-T08: the Phase B exit gate in the plan.

## Notes
- 2026-11-23: epic proposed with the plan and approved by the user. Phase B briefs are written when Phase B opens (after E01-T07).
