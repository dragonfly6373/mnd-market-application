# E05-T07 Align with the built cart booking line and payment methods

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [05-booking.md](../05-booking.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-017](../../adr/017-booking-client.md) D5, D6, D9, D11; [ADR-011](../../adr/011-offered-payment-methods-only.md) D1; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D5; INDEX correction note of 2026-12-02 (run 12)
- **Backend Contracts:** built: backend ADR-075 D6 / E07-T25 (`booking {slotId, resourceId, startsAt, endsAt, holdExpiresAt}` on a booking line, `booking: null` on the others; read from `CartLineBookingResponse`, `CartDetailItemResponse`); backend ADR-077 / E07-T26 (`paymentMethods` omits `cod` for any cart with a booking line; checkout refuses cash first, `422` `bookingPrepaidOnly`). Both verified by the backend worker, not merged.
- **Prerequisites:** E05-T03, E05-T04 (approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
Replace the provisional R31/R34 assumptions in both apps with the built shapes: the cart mock sends `booking: null` on ordinary lines and omits cash for a booking cart; the client stops filtering cash itself and keeps the `bookingPrepaidOnly` handling; a lapsed hold whose facts are still returned does not look live. Excludes E05-T02 (R30 parked).

## Acceptance Criteria
- [x] Cart mock: `booking` object on a booking line, `booking: null` on every other; `paymentMethods` without `cod` for any cart with a booking line (mixed too); checkout refuses cash with `bookingPrepaidOnly` before the offered-provider check.
- [x] `offeredPaymentMethods` returns the backend's list unchanged (ADR-011 D1); `422` `bookingPrepaidOnly` is still worded and drops cash (tested against a read that still lists cash).
- [x] `isHoldLapsed(booking, now)` compares the stored `holdExpiresAt` with the clock; the cart line shows "Giữ chỗ đã hết hạn" (danger colour) instead of "Giữ chỗ đến HH:mm" when lapsed, keeps the slot and "Chọn lại giờ"; no `status` key is read.
- [x] "Provisional" markers removed where they no longer apply (R30's variant `booking` stays provisional).
- [x] Unit tests: shared-logic (`booking`, `carts`, `checkout`: mixed cart, `booking: null`, `isHoldLapsed`), `ui` Cart (live and lapsed hold), page tests in both apps updated.
- [x] e2e specs `cart-booking.spec.js` in both apps reviewed: their expectations (hold "12:45", no cash radio, VietQR places the order) already match the built shapes; only comments changed. **PASSED on host e2e at 71bf950 (orchestrator 2026-12-02): buyer-web 90/90, buyer-zalo-app 37/37.**
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (77 files, 782 tests), `yarn build` all pass; `npx playwright test --list` (run per app: web 90, Zalo 37).
- [x] No secrets or personal data; no slot or hold stored on the client.

## Implementation Steps
- [x] Read the backend DTOs and ADR-077.
- [x] Mock, adapter, checkout helper, cart UI, tests, comments, records.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 12)
- **Verified:** commands above; MemAvailable 4.6 GiB. No browser: the orchestrator runs the host e2e gate. Backend sources read under `/mnd-store-api/src/main/java/.../cart/dto` and `.../booking/dto/HoldFacts.java`, and backend ADR-077.
- **References Consulted:** backend ADR-075 D6, ADR-077; ADR-017, ADR-011, ADR-018 D5.
- **Changes:** `shared-logic`: `mocks/carts.mock.js`, `booking/booking.js` (`isHoldLapsed`), `checkout/checkout.js`, `carts/carts.js`, `mocks/booking.mock.js`, `index.js`, tests; `ui`: `Cart.jsx` (`now` prop for tests), `_cart.scss`; both apps' page tests and e2e comments; records (README R31, R34, INDEX correction note, SAD J11, epic).
- **Blockers/Decisions:** no new ADR (no client decision changed). ASSUMPTION (needs user confirmation): the cart page re-renders on refetch only, so a hold that lapses while the page stays open shows "Giữ chỗ đến" until the next render; checkout refuses with `holdLapsed` anyway. The lapsed-hold wording is unit-tested, not e2e (the browser clock is fixed in the specs).
- **Next:** the other unblocked tasks, if any (E03-T06, E05-T02, E02-T08, E02-T19 are blocked or deferred).

### 2026-12-02 (Session 2, autopilot run 13)
- **Verified:** PASSED on host e2e at 71bf950 (orchestrator 2026-12-02): buyer-web 90/90, buyer-zalo-app 37/37 (includes both `cart-booking.spec.js`). Run 12 merged to `main` with user consent.
- **Next:** none for this task; E05-T02 is unblocked by user decision 2026-12-02 ([ADR-019](../../adr/019-user-decisions-r26-r30.md)).
