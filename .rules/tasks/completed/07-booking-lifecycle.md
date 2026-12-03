# Epic 07: Buyer Booking Lifecycle

**Status:** COMPLETE on the PROVISIONAL mock (archived 2026-12-03, autopilot run 18); host e2e PASSED at 70d60ce (orchestrator, 2026-12-03); policies P1–P5 decided by user decision 2026-12-03 (16a); R36 built by the backend (ADR-082) and adopted by E07-T07
**Phase:** E
**Goal and ownership:** Complete the end-to-end customer booking flow: self-cancel, reschedule, waitlist and reminder preferences, in both apps. **User decision 2026-12-03** (decision 16) unparks Option 5; it amends ADR-017 §2 D8 and the backend's user-approved ADR-043 D9.
**Reading list:** [ADR-023](../../adr/023-booking-buyer-lifecycle.md); [ADR-017](../../adr/017-booking-client.md) §5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) J11; [plan](../../plans/csp-and-booking-lifecycle-plan.md); request `/contracts/backend-requests/MARKET-REQ-2026-12-03-booking-buyer-lifecycle.md` (R36).
**Prerequisites and boundaries:** Epic 05 (complete). R36 was built by the backend (ADR-082) the same day; E07-T07 adopted the real contract. Option 7 (multi-stall cart, chat, notifications) is staged: it is unparked right after this epic and is NOT built here.

## Tasks

- [x] E07-T01: adapters, policy module, mock. [brief](E07-T01-booking-lifecycle-adapters-and-mock.md)
- [x] E07-T02: cancel with a policy confirmation. [brief](E07-T02-booking-cancel.md)
- [x] E07-T03: reschedule through the slot picker. [brief](E07-T03-booking-reschedule.md)
- [x] E07-T04: waitlist on a full slot. [brief](E07-T04-booking-waitlist.md)
- [x] E07-T05: reminder preferences. [brief](E07-T05-booking-reminder-preferences.md)
- [x] E07-T06: epic gate. [brief](E07-T06-epic-gate.md)
- [x] E07-T07: adopt the built R36 contract, [ADR-024](../../adr/024-built-booking-lifecycle-contract.md). [brief](E07-T07-adopt-built-lifecycle.md)

## Verification Gates
`yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list`; e2e host only.

## Notes
- 2026-12-03: created and delivered by autopilot run 18. Policy answers change `packages/shared-logic/src/booking/booking-policy.js` and R36; ADR-023 §2 lists the options.
- 2026-12-03 (run 19): host e2e of both apps PASSED at 70d60ce (orchestrator). P1–P5 decided by user decision 2026-12-03 (16a: "Booking policies ALL APPROVED as the defaults: P1 buyers may cancel up to 2 hours before the slot start; P2 store staff refund manually, no automatic refund on cancellation in phase 1; P3 reschedule at most once, exact same service and same pricing tier; P4 waitlist notification-only, first to complete checkout gets the slot; P5 opt-in, one Web Push 2 hours before"). The values in `booking-policy.js` stay.
