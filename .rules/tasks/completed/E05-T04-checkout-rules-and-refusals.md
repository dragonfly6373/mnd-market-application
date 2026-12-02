# E05-T04 Checkout rules and refusals

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [05-booking.md](../05-booking.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-017](../../adr/017-booking-client.md) D6, D9, D11; [ADR-011](../../adr/011-offered-payment-methods-only.md) (offered payment methods only); [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D5
- **Backend Contracts:** built: booking refusal `reason`s (E17-T12: `slotClosed`, `slotFull`, `slotNotFound`, `holdLapsed`), cart reasons of backend ADR-069 (`bookingPrepaidOnly`); **NOT built:** R31 / E07-T25 (slot facts on the cart read), so `hasBooking` is provisional and the refusal path is the one the real backend exercises today
- **Prerequisites:** E05-T03 (approved); E05-T02 blocked (no UI adds a booking line yet)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
Checkout of a cart that holds a slot, on both apps: cash is not offered (prepaid only); a `bookingPrepaidOnly` refusal that still arrives is worded and removes cash from the choices; `slotFull`, `slotClosed`, `slotNotFound` and `holdLapsed` are worded and lead back to the cart ("Về giỏ hàng để chọn lại giờ"), with the availability read again afterwards. Excluded: the picker (E05-T02).

## Acceptance Criteria
- [x] `offeredPaymentMethods` drops `cod` when the cart holds a slot; an ordinary cart keeps the backend's list.
- [x] `toCheckoutProblem` maps `bookingPrepaidOnly`, `slotFull`/`slotClosed`/`slotNotFound` and `holdLapsed` by `reason` only; a `409` without one stays a cart change.
- [x] Both checkout pages show the notices; after `bookingPrepaidOnly` cash leaves the choices; the cart is kept; the booking queries are invalidated after a slot refusal (ADR-017 D9, D11).
- [x] Mock (provisional): cash refused `422` `bookingPrepaidOnly`; a started slot `409` `slotClosed`; a lapsed hold `409` `holdLapsed`; a live hold renewed for 15 minutes on prepare; the order mock lists the booking variant.
- [x] Unit tests: shared-logic (6 new), page tests in both apps (3 each).
- [x] e2e: `e2e/cart-booking.spec.js` in both apps, the test "checkout of a booking cart: no cash, VietQR places the order" (host e2e passed at 5a6c4bd (orchestrator, 2026-12-02)).
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (77 files, 779 tests), `yarn build`, `npx playwright test --list` (web 90, Zalo 37).
- [x] No secrets or personal data stored or logged; no slot or hold stored on the client.

## Implementation Steps
- [x] Read ADR-017 D6, D9, checkout and its mock.
- [x] Client rules, notices, mock rules, tests, gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 10)
- **Verified:** lint, deps, vitest (77 files, 779 tests), build clean; `playwright test --list` web 90, Zalo 37; MemAvailable 2.4 GiB. No browser: **the orchestrator runs the host e2e gate**.
- **References Consulted:** ADR-017 D6, D9, D11; ADR-011; checkout code and cart mock.
- **Changes:** `shared-logic`: `checkout.js` (`offeredPaymentMethods`, three new `CheckoutProblem`s, availability invalidation), `mocks/booking.mock.js` (`MOCK_BOOKING_VARIANT` moved here), `mocks/carts.mock.js` (booking rules at prepare and complete), `mocks/orders.mock.js`; both `CheckoutPage.jsx`; tests; e2e.
- **Blockers/Decisions:** ASSUMPTION (needs user confirmation): the backend's `paymentMethods` for a booking cart is not known to exclude cash (E07-T25 is not built), so the client both hides cash when the read says the cart holds a slot and handles `bookingPrepaidOnly` at checkout; the mock lists both methods for a booking cart. ASSUMPTION (needs user confirmation): the fulfillment step is unchanged for a booking line (ADR-017 D6). A "lapsed" or "closed" slot sends the buyer to the cart rather than offering a retry in place.
- **Next:** E05-T06 (epic gate, partial: E05-T02 blocked, R30 parked, R31 not built).

### 2026-12-02 (Session, run 11)
- **Verified:** host e2e passed at 5a6c4bd (orchestrator, 2026-12-02): Mini App 37/37, buyer-web 90/90 (full re-run). Orchestrator spec fix `5a6c4bd`: the cart-booking specs expect the no-active-cart 404 of `GET /carts/current`.
