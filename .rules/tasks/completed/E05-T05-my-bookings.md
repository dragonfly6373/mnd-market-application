# E05-T05 My bookings

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [05-booking.md](../05-booking.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-017](../../adr/017-booking-client.md) D8, D10, D12; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J11
- **Backend Contracts:** built `GET /booking/me/bookings` (backend E17-T10, E17-T13: `title`, `storeId`; `title` may be null); `orderDisplayId` NOT built (deferred by backend ADR-075 D7)
- **Prerequisites:** E05-T01 (approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
`/bookings` ("Lịch đặt của tôi") in both apps: the buyer's bookings newest slot first, "Xem thêm", the chips "Sắp tới" and "Đã qua" (client-side, `isUpcomingBooking`), each row with title, day, start–end time (market time), quantity, status label, and a link to its order. An entry in the account menu of both apps. No cancel or reschedule (backend defers it). Part of this task: the E05-T01 adapters already read the built E17-T12/E17-T13 shapes (`title`, `storeId`, refusal reasons), re-checked here.

## Acceptance Criteria
- [x] `BookingList` (ui) renders rows, empty state per chip, loading, error with retry, "Xem thêm"; unit tests incl. axe.
- [x] Unknown status shows as it came and warns once (dev); a null `title` shows "Đặt giờ"; a row without `orderId` has no link.
- [x] `/bookings` route and account-menu entry in both apps; signed out shows the sign-in prompt; page tests in both apps.
- [x] e2e specs in both apps (`e2e/bookings.spec.js`; host e2e passed at 5a6c4bd (orchestrator, 2026-12-02)).
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (75 files, 751 tests), `yarn build`, `npx playwright test --list` (web 86, Zalo 35).
- [x] No secrets or unmasked personal data; nothing stored on the client.

## Implementation Steps
- [x] `BookingList` and styles; `BookingsPage` per app; routes and menu entries.
- [x] Unit and page tests; e2e specs; gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 10)
- **Verified:** brief written and activated (autopilot approval).
- **References Consulted:** ADR-017 D8, the E05-T01 adapters and mock, `OrderList` and `OrdersPage` as the pattern.
- **Changes:** `ui/components/Bookings.jsx` (+ test), filter-chip style in `_orders.scss`, two icons in `styles/icons.scss`; `BookingsPage.jsx` and `Bookings.test.jsx` in both apps; route `bookings` and the account-menu entry "Lịch đặt của tôi" in both apps; `SignInRequired` takes a title and description; `e2e/bookings.spec.js` in both apps.
- **Verified:** gates as ticked above; MemAvailable 3.7 GiB. No browser here: **the orchestrator runs the host e2e gate** (rules applied: in-app navigation after sign-in, exact list names, expected-404 rule for the order detail's seller-rating and the closed store).
- **Blockers/Decisions:** E05-T01 adapters already match the built E17-T12 (reasons) and E17-T13 (`title`, `storeId`) shapes: no change needed. `orderDisplayId` is deferred by the backend, so a row shows no order number and links to the order. ASSUMPTION (needs user confirmation): "Sắp tới" and "Đã qua" filter the loaded pages on the client (the backend filters by status only), so "Đã qua" may need "Xem thêm"; the page opens on "Sắp tới"; a row's quantity reads "n chỗ".
- **Next:** E05-T03.

### 2026-12-02 (Session, run 11)
- **Verified:** host e2e passed at 5a6c4bd (orchestrator, 2026-12-02): Mini App 37/37, buyer-web 90/90 (full re-run). Orchestrator spec fix `5a6c4bd`: the cart-booking specs expect the no-active-cart 404 of `GET /carts/current`.
