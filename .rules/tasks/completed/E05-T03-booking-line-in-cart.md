# E05-T03 Booking line in the cart

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [05-booking.md](../05-booking.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-017](../../adr/017-booking-client.md) D4, D5, D9, D11; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J11
- **Backend Contracts:** built: add-line with `slotId` (`AddCartLineItemRequest`), booking `reason`s (E17-T12; cart reasons of backend ADR-069); **NOT built:** R31 / backend E07-T25 (`booking {slotId, resourceId, startsAt, endsAt, holdExpiresAt}` on a cart line): provisional mock only
- **Prerequisites:** E05-T01 (approved); E05-T02 (picker) is blocked, so no UI adds a booking line yet
- **Status:** approved (autopilot, 2026-12-02)

## Objective
A booking line in the cart read and on the cart page of both apps: the slot (day, start–end in market time), "Giữ chỗ đến HH:mm" when the read carries the hold expiry, quantity changes the slot may refuse (the reason is worded, the line kept), and "Chọn lại giờ" (removes the line, so the hold is released, and opens the stall page where the picker will be). Excluded: the picker (E05-T02, blocked), checkout rules (E05-T04).

## Acceptance Criteria
- [x] `toCart` reads `booking` (PROVISIONAL R31) per line and `hasBooking` per cart; a malformed booking is no booking; the hold expiry may be absent (no text).
- [x] Cart mock (provisional): a bookable variant held with `slotId`; refusals with the additive reasons `slotFull`, `slotRequired`, `slotOnOrdinaryVariant`, `slotNotFound`, `bookingLineNotMergeable` (guest cart), `holdLapsed` on a change; 15-minute hold.
- [x] `CartView`: slot and hold text, "Chọn lại giờ" only on a booking line; `cartErrorCopy` words a booking refusal by its `reason` only (`bookingReasonProblem`), other conflicts stay generic.
- [x] Both cart pages: "Chọn lại giờ" removes the line, then opens the stall page; a failed removal keeps the line and the page.
- [x] Unit tests: shared-logic (9 new), ui (4 new), page tests in both apps (3 each).
- [x] e2e specs `e2e/cart-booking.spec.js` in both apps (host e2e passed at 5a6c4bd (orchestrator, 2026-12-02)).
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (75 files, 767 tests), `yarn build`, `npx playwright test --list` (web 88, Zalo 36).
- [x] No secrets or personal data stored or logged; no slot or hold stored on the client.

## Implementation Steps
- [x] Read ADR-017 D4, D5, D9 and the cart code and mock.
- [x] Adapter, mock, ui, pages; tests; gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 10)
- **Verified:** lint, deps, vitest (75 files, 767 tests), build clean; `playwright test --list` web 88, Zalo 36; MemAvailable 2.0 GiB at the final run. No browser: **the orchestrator runs the host e2e gate**. e2e rules applied: sign in first, navigate in-app after it, `exact` names, the refused increase's 409 allowed in the console check.
- **References Consulted:** ADR-017 D4, D5, D9; the cart mock and `carts.js`; backend `/mnd-store-api` booking and cart reasons through E05-T01's notes.
- **Changes:** `shared-logic`: `toCart` (`booking`, `hasBooking`), `useCartLineActions` actions resolve to a boolean, `bookingReasonProblem`, `mocks/carts.mock.js` (bookable variant `var_mock_court_hour`, `MOCK_BOOKING_VARIANT`), `mocks/booking.mock.js` (`courtSlot`); `ui`: `Cart.jsx`, `_cart.scss`; both `CartPage.jsx`; tests; the e2e specs add the booking line through the mock's route in the page, since the picker is blocked.
- **Blockers/Decisions:** R31 (E07-T25) is not built, so `booking` on the cart read stays provisional; on the real backend the line has no slot facts and shows only title, quantity and price (the adapter returns `booking: null`, "Chọn lại giờ" is then not offered). ASSUMPTION (needs user confirmation): "Chọn lại giờ" removes the line first, then opens the stall page (the picker does not exist yet; ADR-017 D5 says "reopens the picker"). ASSUMPTION (needs user confirmation): the quantity cap is not checked on the client (the cart does not know the slot's remaining places); the backend's refusal is shown. The mock's guest-cart refusal reason `bookingLineNotMergeable` follows ADR-017 D4.
- **Next:** E05-T04.

### 2026-12-02 (Session, run 11)
- **Verified:** host e2e passed at 5a6c4bd (orchestrator, 2026-12-02): Mini App 37/37, buyer-web 90/90 (full re-run). Orchestrator spec fix `5a6c4bd`: the cart-booking specs expect the no-active-cart 404 of `GET /carts/current`.
