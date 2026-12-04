# E13-T07 Group size when joining a waitlist

## Metadata
- **Owner:** not assigned and autopilot agent (run 37)
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D7 (amends ADR-023 D6, §3); ADR-023 D6
- **Backend Contracts:** built `POST /booking/slots/{slotId}/waitlist {quantity}` (1 to the slot's capacity, `invalidQuantity`); no request
- **Prerequisites:** Epic 07 (complete)
- **Status:** approved (autopilot, 2026-12-04)

## Objective
"Báo khi có chỗ" on a full slot first asks the group size, then joins with it (was a fixed 1), in both apps. Exclusions: the first-in-line hold (E13-T06).

## Acceptance Criteria
- [x] The button opens "Số người trong nhóm" (stepper, starts at 1) with "Xác nhận chờ chỗ" and "Quay lại"; the POST carries the chosen quantity (`StallWaitlist.test.jsx` of both apps; `BookingLifecycle.test.jsx`).
- [x] A refused size shows "Số người vượt quá sức chứa của giờ này…" and keeps the group open.
- [x] Both apps; stubbed spec `waitlist` extended (group of 2, "2 chỗ" on my bookings, no overflow, axe), desktop and phone-360.
- [x] Gates: lint, check:deps, scoped vitest, build, `playwright test --list`.
- [x] No personal data added.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 37)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`) 83 passed (8 files incl. `booking-lifecycle.test.js`, `SlotPicker`, both `StallWaitlist`); `playwright test --list` `booking-lifecycle.spec.js` buyer-web 8, Mini App 4. e2e not run (host only). Full suite: not run (scoped per testing plan).
- **References Consulted:** backend `WaitlistRequest`, `BookingWaitlistService.join`, `AvailableSlot` (no capacity).
- **Changes:** `booking-lifecycle.js` (`WAITLIST_GROUP_MAX`, `useSlotWaitlist.join(slot, groupSize)`, `invalidQuantity` wording), `SlotPicker.jsx`, `_slot-picker.scss`, tests and specs.
- **Blockers/Decisions:** CONFIRMED by user decision 2026-12-04: cap 20 (the availability read has no capacity; Q3); wording "Số người trong nhóm"; a partly full slot (`remaining` above 0 but below the group) is still not offered a waitlist.
- **Next:** host e2e.

### 2026-12-04 (host gate, run 38)
- **Verified:** orchestrator host scoped gate at `5dfc951`: lint, vitest 581/581, build, buyer-web e2e 14/14, buyer-zalo-app e2e 7/7 (`logs/host-gate-market-scoped-5dfc951.log`, exit=0). Full suite: not run (scoped per testing plan).
