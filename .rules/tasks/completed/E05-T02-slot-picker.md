# E05-T02 Slot Picker

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** sandbox/main
- **Parent Epic:** [05-booking.md](../05-booking.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-017](../../adr/017-booking-client.md) D2–D4, D9, D11, D12; [ADR-019](../../adr/019-user-decisions-r26-r30.md) D1, D3, D4; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D5; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J11
- **Backend Contracts:** built: availability `GET /booking/resources/{resourceId}/availability` (E17-T04, E17-T12 reasons), the cart add-line with `slotId` (E07-T15/T17, E07-T25). **Provisional: R35** (`MARKET-REQ-2026-12-02-booking-variant-resource-lookup.md`, sent, unanswered): `GET /booking/variants/resources?variantIds=&channelId=`
- **Prerequisites:** E05-T01, E05-T03, E05-T04, E05-T07 (approved); user decision 2026-12-02 (R30 option B, ADR-019 D1)
- **Status:** approved (autopilot, 2026-12-02); the lookup stays provisional until the backend answers R35

## Objective
"Chọn giờ" on a bookable variant of the stall page of both apps (found by the booking-owned lookup, not by a field on listing variants), a picker dialog with day tabs, slot radios, a quantity and region refusals by `reason`, sign-in first, and the add-line with `slotId`. Excludes the real lookup route (R35), standalone holds, countdowns.

## Acceptance Criteria
- [x] One batch lookup per menu (variant IDs of the listings, channel of the cluster) marks bookable variants; an ordinary variant keeps "Thêm"; a failed lookup leaves the menu ordinary and warns (ADR-019 D4). Tests: `shared-logic` booking (5), `StallBooking.test.jsx` in both apps.
- [x] The picker reads `GET /booking/resources/{id}/availability` with the cluster's `channelId` and `regionId`, 7 days by default and "Xem ngày khác" to 31 days; day tabs (`tablist`), one radio per slot named by time, places and price, a full slot disabled; "Còn n chỗ", "Giá giảm", "Cần tối thiểu n người". Tests: `SlotPicker.test.jsx` (12), page tests.
- [x] Quantity from 1 to the places left (starting at the minimum people a slot needs); the confirm button is absent for a signed-out buyer, who gets "Đăng nhập để giữ chỗ" with `returnTo` the stall.
- [x] Confirm = the cart add-line `{variantId, quantity, slotId}`, no price; success closes the picker and shows "Đã thêm … vào giỏ"; a refusal is worded by its `reason` in the picker (`slotFull`, `slotClosed`, `slotNotFound`, `holdLapsed`, `regionNotServed`, `unknownRegion`) and a slot refusal reads the availability again; the stall-switch confirmation still comes first.
- [x] Offline: "Có thể đã cũ" and the confirm button disabled. Region refusal: no slots, no retry. Loading, empty, error states.
- [x] Platform coverage: both apps, phone width via the shared styles; axe clean in unit tests; e2e specs `slot-picker.spec.js` in both apps. **PASSED on host e2e at cee8e55, orchestrator 2026-12-02; spec fix cee8e55** (the first host run at c81af34 failed only in `slot-picker.spec.js`: it expected "Giỏ hàng 1 món" after a quantity-2 hold, but the cart count is the sum of quantities, ADR-005 D8). Host e2e at cee8e55: buyer-web 94/94, buyer-zalo-app 39/39.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (80 files, 814 tests), `yarn build` pass; `npx playwright test --list` web 94, Zalo 39.
- [x] No secrets or personal data; no slot, hold or price stored on the client; no new dependency.

## Implementation Steps
- [x] Read ADR-017, ADR-019, the availability adapter, the cart add-line and the stall page.
- [x] Provisional lookup adapter, hook, mock route (marked PROVISIONAL, R35), listing mock with the bookable product on `stallId` requests only.
- [x] `SlotPicker`, `AddToCart` "Chọn giờ", styles, both stall pages, unit, page and e2e tests.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 13)
- **Verified:** commands above; MemAvailable 5.1 GiB at the full run (1.4 GiB earlier: scoped runs with 1 worker). No browser: the orchestrator runs the host e2e gate.
- **References Consulted:** ADR-017, ADR-018 D5, ADR-019; backend `BookingStorefrontController` (availability route).
- **Changes:** `shared-logic`: `booking/booking.js` (`toVariantResources`, `fetchVariantResources`, `useVariantResources`, `useSlotAvailability`, `useSlotPicking`), `carts/carts.js` (`slotId`, `quantity` on the add), mocks (`booking.mock.js` lookup route, `listings.mock.js` bookable product on stall pages), tests; `ui`: `SlotPicker.jsx`, `AddToCart`, `_slot-picker.scss`; both `StallPage.jsx`; e2e specs; `stall.spec.js` (web) menu count 5 → 6, `StallPage.test.jsx` list.
- **Blockers/Decisions:** R35 unanswered: the route, its query, its answer (absent vs `null`) and its caching are the storefront's proposal; the backend may answer differently, then a follow-up aligns the adapter. ASSUMPTIONS (needs user confirmation): a failed lookup does not block the menu (ADR-019 D4); the picker opens its availability for 7 days and "Xem ngày khác" jumps to the 31-day maximum in one step; the quantity starts at the slot's minimum number of people; the court is listed on its stall page only in the mock.
- **Next:** E05-T08 (second epic gate); host e2e of `slot-picker.spec.js`.
