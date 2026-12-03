# Epic 05: Booking

**Status:** COMPLETE (archived 2026-12-02); user decision 2026-12-02 (scope C; R30 option B, ADR-019). T01–T09 approved; host e2e passed at cee8e55 (buyer-web 94/94, buyer-zalo-app 39/39); R35 built by the backend (E17-T14, not merged).
**Goal:** buyers pick a slot of a bookable product, hold it in the cart, pay, and see their bookings.
**Ownership:** `packages/ui`, `packages/shared-logic`, `apps/buyer-web`, `apps/buyer-zalo-app`; `packages/api-client` only if a task proves it needs a change.

## Reading List
- [ADR-017](../../adr/017-booking-client.md)
- [Plan](../../plans/buyer-feedback-booking-plan.md) §5
- [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J11, §9
- Backend: [Booking SAD §8, §14](../../backend-api/specs/02-12_SAD_Booking_Management.md)
- Requests: R30 answered by the user (option B, [ADR-019](../../adr/019-user-decisions-r26-r30.md)), the lookup proposed as R35 (sent); R31 built (E07-T25), R34 built (ADR-077, E07-T26), R32 built (E17-T12), R33 built in the code (E17-T13) (backend ADR-075; [ADR-018](../../adr/018-backend-answers-2026-12-02.md)); see [README](../README.md)


## Prerequisites and Boundaries
- Prerequisite: Epic 02 phase B tasks approved (sign-in, orders, cart, checkout).
- A task uses a provisional `*.mock.js` adapter shaped like the built contract (plan §5). It reaches `approved` with the dependency recorded; the epic gate waits for the answered requests.
- Every e2e spec runs on the host only (browsers cannot run in the sandbox); its criterion stays unticked until the orchestrator confirms it.
- Buyer-facing text is Vietnamese; routes, keys, code and documents are English.

## Tasks

- [x] **E05-T01: Booking adapters and mocks (ADR-017 D3, D11).** **Approved (autopilot, 2026-12-02):** [brief](E05-T01-booking-adapters.md); 12 tests; mock of the built availability and my-bookings routes; R30 and R31 shapes are provisional adapters only. `shared-logic/src/booking/`: availability (with `channelId`, `regionId`, window), my bookings, booking facts on listing variants and cart lines; `booking.mock.js`; query keys; unit tests.
- [x] **E05-T02: Slot picker (ADR-017 D2–D4, D12; ADR-019 D1, D3, D4).** **Approved (autopilot, 2026-12-02); host e2e open:** [brief](E05-T02-slot-picker.md); "Chọn giờ" on a bookable variant (found by the provisional R35 lookup), day tabs, slot radios, quantity, region refusals by `reason`, sign-in first, add-line with `slotId`; both apps; unit tests; e2e `slot-picker.spec.js` written, host run pending.
- [x] **E05-T03: Booking line in the cart (ADR-017 D5; R31).** **Approved (autopilot, 2026-12-02):** [brief](E05-T03-booking-line-in-cart.md); slot and hold expiry on the line (provisional mock of R31 / E07-T25), refusals by reason, "Chọn lại giờ"; e2e written, host run pending.
- [x] **E05-T04: Checkout rules and refusals (ADR-017 D6, D9; R32).** **Approved (autopilot, 2026-12-02):** [brief](E05-T04-checkout-rules-and-refusals.md); prepaid only (cash hidden for a booking cart, `bookingPrepaidOnly` handled), lapsed hold, slot refusals by reason with a way back to the cart; e2e written, host run pending.
- [x] **E05-T05: My bookings (ADR-017 D8; R33).** **Approved (autopilot, 2026-12-02):** [brief](E05-T05-my-bookings.md); `/bookings` in both apps with the chips "Sắp tới" and "Đã qua", statuses, links to orders, account-menu entry; e2e written, host run pending.
- [x] **E05-T06: Epic gate (partial, autopilot 2026-12-02).** [brief](E05-T06-epic-gate.md); SAD rows updated, R34 sent. **The epic stays open and is not archived:** E05-T02 is blocked on R30 (user decision), R31 (E07-T25) is not built, and the host e2e of E05-T03, T04, T05 is unconfirmed.
- [x] **E05-T07: Align with the built cart booking line and payment methods (ADR-017 D5, D6; R31, R34).** **Approved (autopilot, 2026-12-02):** [brief](E05-T07-align-built-cart-booking.md); built `booking` / `booking: null` on cart lines, built `paymentMethods` without cash, a lapsed hold judged by `holdExpiresAt`; e2e specs reviewed, host run pending.
- [x] **E05-T08: Epic gate (second run, partial, autopilot 2026-12-02).** [brief](E05-T08-epic-gate-2.md); **the epic stays open:** R35 unanswered and the host e2e of the picker unconfirmed.
- [x] **E05-T09: Align with the built lookup (ADR-019 D3; R35).** **Approved (autopilot, 2026-12-02):** [brief](E05-T09-align-built-lookup.md); batches of 50, `kind` mapped, `200 []` and `400 invalidVariantIds` handled, mock and markers aligned.

## Verification Gates
As Epic 03.

## Notes
- 2026-12-02: epic written (autopilot run 7). R30 is Blocking: with it unanswered, E05-T02..T05 stay on the provisional mock and the gate cannot close.
- 2026-12-02: backend ADR-075: R31–R33 accepted, not built; R30 parked for a user decision (a stall selling slots, and the route that names a variant's resource). E05-T02 blocked.
- 2026-12-02 (run 9): E05-T01 approved. The backend built E17-T12 (booking reasons) and E17-T13 (`title`, `storeId` on my bookings) the same day; E07-T25 (cart line booking facts) is still not built. E05-T05 can start without R30.
- 2026-12-02 (run 10): E05-T05 approved (built `title`, `storeId`; no `orderDisplayId`). E05-T01's adapters already match E17-T12 and E17-T13.
- 2026-12-02 (run 12): the backend built R31 (E07-T25) and R34 (ADR-077, E07-T26). E05-T07 aligned both apps; only R30 (E05-T02) keeps the epic open.
- 2026-12-02 (run 10): E05-T03, T04, T05, T06 (partial gate) approved. R34 sent (does a booking cart's `paymentMethods` omit cash?). The booking line and prepaid checkout run on the provisional R31 mock.
- 2026-12-02 (run 13): user decision 2026-12-02 (R30 option B): bookable variants are sold in phase 1 and found by a booking-owned lookup (R35, [ADR-019](../../adr/019-user-decisions-r26-r30.md) D1). E05-T02 unblocked on a provisional mock of R35. E05-T07 host e2e PASSED at 71bf950 (orchestrator 2026-12-02).
- 2026-12-02 (run 13): E05-T02 approved on a provisional mock of R35 (sent); E05-T08 (second partial gate). E05-T09 waits for the backend.
- 2026-12-02 (run 14): host e2e passed at cee8e55; R35 answered and built (backend E17-T14); E05-T09 approved; epic archived. Carried: the host check against a rebuilt mnd-dev (backend merge pending).
- 2026-12-03 (run 15): PASSED on host e2e at e05caf1, orchestrator 2026-12-03 (buyer-web 94/94, buyer-zalo-app 39/39, vitest 816/816, `yarn lint` OK). R35 (backend E17-T14) is merged in backend `main` `784fff2`.
