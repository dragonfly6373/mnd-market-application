# E02-T07 Payment Instructions (J6)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D8; [ADR-003](../../adr/003-backend-storefront-contracts.md) D5; [ADR-006](../../adr/006-checkout-client-flow.md) D7; [ADR-007](../../adr/007-payment-instructions-client.md) D1–D8 (approved 2026-11-24); [ADR-009](../../adr/009-vietqr-payment-conveniences.md) D2 (approved 2026-11-25; supersedes ADR-007 D3 in part); [SAD](../../specs/02-1_SAD_Storefront.md) §4 J6, §7, §12
- **Backend Contracts:** `GET /me/orders/{orderId}` (backend E08-T06-B, built; [backend ADR-048](../../backend-api/adr/048-market-buyer-storefront-client.md) D5); `GET /orders/{orderId}/payment-instructions` ([backend ADR-047](../../backend-api/adr/047-local-market-residential-mvp.md) D7; E07-T18, E08-T15), approved, not built, response fields undocumented. **Blocker for the real contract:** R13 `MARKET-REQ-2026-11-24-payment-instructions-response.md` (pending; provisional mock)
- **Prerequisites:** E02-T06 (approved 2026-11-24, `949a96e`, `9d6803e`)
- **Status:** approved (2026-11-25)

## Objective
`/orders/{orderId}/payment` on `buyer-web` (ADR-007): the order is read first (`GET /me/orders/{orderId}`). For `vietqr_direct`, the screen shows the code drawn from the backend's payload, unchanged; the amount, the reference, and the payee exactly as received; copy actions; a PNG save; and the message that the stall confirms receipt. For `cod`, cash instructions. Captured and cancelled states, and sign-in when signed out. No "I have paid" button. `QrCode` lives in `@mnd-market/ui`. Excludes order history and the status wording table (E02-T10), and the Mini App screen (E02-T09).

## Acceptance Criteria
- [x] The QR and reference are displayed unmodified (test decodes the drawn code with `jsqr` and compares it with the mock payload)
- [x] `cod` shows cash instructions without calling the instructions route; captured, cancelled, signed-out, `404` and malformed states (ADR-007 D3, D5, D6)
- [x] "Lưu ảnh mã QR" downloads a PNG of the code
- [x] ADR-009 D2 (added 2026-11-25): "Số tiền" shows "45.000 ₫" and copies `45000`; the code is 300 px wide, or the full column when narrower
- [x] Copy works with a screen-reader announcement and a fallback when the clipboard is unavailable
- [x] axe clean with colour contrast in the browser check; 360 px
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [x] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [x] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-24 (Session 1)
- **Verified:**
  - Prerequisite E02-T06 approved 2026-11-24 (commits `949a96e`, `9d6803e`).
  - Backend: `GET /me/orders/{orderId}` is built (E08-T06-B, approved 2026-11-23; `BuyerOrderDetail` with `displayId`, `totals.total`, `payment {providerId, state}`, `buyerStatus`, `fulfillment.mode`). E07-T18 and E08-T15 are approved and not started. The payment-instructions response has no documented fields; the payload is an EMVCo text string, not an image.
  - `git status` was clean before activation.
- **References Consulted:**
  - Backend: ADR-047 D7, D8; ADR-048 D5; the E08-T06-B brief; the `oms.dto.Buyer*` records; `payment.dto.BuyerPaymentState`; Local Market SAD §7, §8; OMS SAD payment-instructions note; tasks 07 (E07-T18) and 08 (E08-T15).
  - Local: SAD §4 J6, §7, §12; ADR-003 D5, D6; ADR-004 D5; ADR-006 D7.
  - npm: `uqr` 0.1.3 (MIT, no dependencies, 2026-04-03); `lean-qr` 2.7.4; `qrcode-generator` 2.0.4; `qrcode` 1.5.4 (depends on `pngjs`, `yargs`); `jsqr` 1.4.0.
- **Changes:** activated the brief (`git mv` from `backlog/`).
- **Blockers/Decisions:**
  - The user's activation answers (2026-11-24):
    - E02-T06: align with backend ADR-056 and ADR-058 first, then approve (done: `9d6803e`, approved);
    - the response shape: write R13 and build against a provisional mock;
    - QR image: drawn on the client with a library (ADR-007);
    - order data: read `GET /me/orders/{orderId}` first.
  - Written: R13 in `backend-api/input/`, and [ADR-007](../../adr/007-payment-instructions-client.md) (PROPOSED).
- **Next:** after approval of the startup statement and ADR-007, add `uqr` and `jsqr`, then `shared-logic` (`useOrder`, `usePaymentInstructions`, the orders mock), then `ui` (`QrCode`, `CopyValue`, the payment views), then the `buyer-web` page and tests.

### 2026-11-24 (Session 2)
- **Hypothesis:** the screen picks one view from the order read, plus the instructions for a VietQR order awaiting payment. The code is drawn from the payload unchanged, so decoding the drawn code, the code on screen, and the saved PNG all give back the exact payload. A cash order never requests instructions.
  - **Discriminating checks:** a `jsqr` round trip on the SVG path (unit), the element screenshot and the downloaded PNG (browser); the request log for cash and confirmed orders.
- **Verified:**
  - `yarn lint` is clean.
  - `yarn test`: 41 files, 347 tests (319 before).
  - `yarn check:deps`: dependency direction OK.
  - `yarn build` passes for both apps, with no mock ID, mock BIN, or mock payee in `dist/` or `www/`.
  - Bundles: `uqr` is only in the lazy `OrderPaymentPage` chunk (21.05 kB, 7.89 kB gzip). The web main chunk is 26.46 kB, against 26.39 kB without this change. The Mini App bundle has no `uqr`.
  - `test:e2e`: buyer-web 40/40 (38 before; new `payment.spec.js` at phone-360 and desktop), buyer-zalo-app 13/13. The checkout browser check now continues into J6:
    - the order and instructions requests, in that order;
    - the code on screen decodes (Chromium pixels → `jsqr`) to the mock payload;
    - "Sao chép" puts exactly `1043` on the clipboard and shows "Đã sao chép";
    - the downloaded `vietqr-1043.png` decodes to the same payload;
    - no "I have paid" button; no horizontal overflow at 360 px; axe (WCAG 2.1 AA, contrast included) clean;
    - no storage write contains the address, the note, the account number, the holder, or the payload.
  - `payment.spec.js`: signed out on `/orders/order_mock_paid/payment` → "Đăng nhập" → the real `oidc-client-ts` and the stand-in issuer → back on the order, "Gian hàng đã xác nhận nhận tiền", with no instructions request; axe clean.
  - Mutations, each caught and then reverted:
    - M1, the code drawn from a payload missing its last character: 2 failures;
    - M2, no clipboard fallback: 1 failure;
    - M3, instructions requested for every order: 2 failures;
    - M4, the payload trimmed in `toPaymentInstructions`: 1 failure.
  - Not run: the real backend. R13, E08-T15 and E07-T18 are not built; E02-T08.
- **References Consulted:** ADR-007 D1–D8; SAD §4 J6, §5.4, §7, §12; backend `BuyerOrderDetail`, `BuyerPaymentState`; the `uqr` 0.1.3 type definitions; CRC-16/CCITT-FALSE check value (`crc16('123456789')` = `29B1`).
- **Changes:**
  - Dependencies: `uqr` 0.1.3 (`@mnd-market/ui`); `jsqr` 1.4.0 (dev, `ui` and `buyer-web`).
  - `shared-logic`:
    - `orders/orders.js`: `orderKeys`, `paymentInstructionsKey`, `PaymentState`, `toOrder`, `fetchOrder`, `useOrder`, `toPaymentInstructions`, `fetchPaymentInstructions`, `usePaymentInstructions`, `PaymentView`, `needsPaymentInstructions`, `paymentViewFor`;
    - `mocks/orders.mock.js`: an order book per mock instance, the built order read, the provisional R13 route, `vietQrPayload`, `crc16`, `MOCK_PAYEE`;
    - the cart mock's completion records the order; `mocks/index.js` wires them together.
  - `ui`: `components/Payment.jsx` (`QrCode`, `qrModules`, `qrPngBlob`, `CopyValue`, `VietQrPayment`, `CashPayment`, `PaymentStatus`) and `styles/_payment.scss`.
  - `styles`: tokens `--color-qr-dark` and `--color-qr-light`; icons `download` and `close-circle-outline`.
  - `buyer-web`: `pages/OrderPaymentPage.jsx` (replaces the E02-T06 placeholder); `_layout.scss`; `Checkout.test.jsx` (the new heading, cash and VietQR on landing); `e2e/checks.js` `decodeQrPng`; `e2e/checkout.spec.js` (J6); `e2e/payment.spec.js`.
  - Tests: `orders/orders.test.js`, `components/Payment.test.jsx`, `pages/OrderPayment.test.jsx`.
  - Records: SAD §4 (routes, J6), §5.4 (orders and payment, mocks), §7, §9 (R13, the order read), §12 (payee data); `adr/INDEX.md`; `QUICK-REFERENCE.md`; epic.
- **Blockers/Decisions:**
  - Local choices:
    - the order's `displayId` is shown as "Đơn hàng #…", and the reference comes from the instructions as received;
    - `CopyValue` focuses and selects the read-only field on fallback;
    - "Lưu ảnh mã QR" draws a PNG at 8 pixels per module;
    - no polling: refetch on focus and on "Kiểm tra lại".
  - Provisional: R13 (the instructions' fields), E08-T15, E07-T18.
- **Next:** user review.

### 2026-11-25 (Session 3: ADR-009 D2)
- **Context:** At the intake of `input/VietQR_DeepLink_Integration.md`, the user put two of its changes into E02-T07 before its review: an amount copy action and a code at least 300 px wide (ADR-009 D2, proposed).
- **Verified:**
  - `yarn lint` is clean; `yarn test`: 41 files, 348 tests (347 before); `yarn check:deps` is OK.
  - `yarn build` passes for both apps, with no mock data in `dist/` or `www/`.
  - `test:e2e`: buyer-web 40/40, buyer-zalo-app 13/13. The checkout browser check now also copies the amount (`45000` on the clipboard), and checks that the code is `min(300 px, column)` wide at 360 px and on desktop.
- **Changes:**
  - `ui/components/Payment.jsx`: `CopyValue` takes `display`; the amount is a `CopyValue`.
  - `ui/styles/_payment.scss`: the code is `min(100%, 18.75rem)`.
  - `buyer-web/_layout.scss`: the page is at most 36 rem wide.
  - Tests: `Payment.test.jsx` (amount copy, button list), `e2e/checkout.spec.js`.
- **Blockers/Decisions:** this change follows the user's explicit decision of 2026-11-25; ADR-009 was approved the same day.
- **Next:** user review.

### 2026-11-25 (Close)
- **Approved** by the user on 2026-11-25, including the ADR-009 D2 amendment (commits `018116d`, `dc7f0f5`). Closed per RULES §12; the close-out goes into the next task's first commit.
