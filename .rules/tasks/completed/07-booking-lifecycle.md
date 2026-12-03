# Epic 07: Buyer Booking Lifecycle

**Status:** COMPLETE on the PROVISIONAL mock (archived 2026-12-03, autopilot run 18); host e2e of `booking-lifecycle.spec.js` pending; **R36 is not built by the backend and policies P1–P5 are OPEN (needs user decision)**
**Phase:** E
**Goal and ownership:** Complete the end-to-end customer booking flow: self-cancel, reschedule, waitlist and reminder preferences, in both apps. **User decision 2026-12-03** (decision 16) unparks Option 5; it amends ADR-017 §2 D8 and the backend's user-approved ADR-043 D9.
**Reading list:** [ADR-023](../../adr/023-booking-buyer-lifecycle.md); [ADR-017](../../adr/017-booking-client.md) §5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) J11; [plan](../../plans/csp-and-booking-lifecycle-plan.md); request `/contracts/backend-requests/MARKET-REQ-2026-12-03-booking-buyer-lifecycle.md` (R36).
**Prerequisites and boundaries:** Epic 05 (complete). Everything is built on the provisional mock of R36; no real route exists. Option 7 (multi-stall cart, chat, notifications) is staged: it is unparked right after this epic and is NOT built here.

## Tasks

- [x] E07-T01: adapters, policy module, mock. [brief](E07-T01-booking-lifecycle-adapters-and-mock.md)
- [x] E07-T02: cancel with a policy confirmation. [brief](E07-T02-booking-cancel.md)
- [x] E07-T03: reschedule through the slot picker. [brief](E07-T03-booking-reschedule.md)
- [x] E07-T04: waitlist on a full slot. [brief](E07-T04-booking-waitlist.md)
- [x] E07-T05: reminder preferences. [brief](E07-T05-booking-reminder-preferences.md)
- [x] E07-T06: epic gate. [brief](E07-T06-epic-gate.md)

## Verification Gates
`yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list`; e2e host only.

## Notes
- 2026-12-03: created and delivered by autopilot run 18. Policy answers change `packages/shared-logic/src/booking/booking-policy.js` and R36; ADR-023 §2 lists the options.
