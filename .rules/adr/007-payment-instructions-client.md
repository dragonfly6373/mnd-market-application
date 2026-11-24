# ADR-007: The Payment Screen Reads the Order, Then Draws the Backend's VietQR Payload Unchanged

**Status:** APPROVED (2026-11-24). On 2026-11-24 the user answered the three activation questions of E02-T07 (R13 plus a mock for the response shape, a client QR library, and reading the order first), and approved this record as written the same day.
**Date:** 2026-11-24
**Scope:** `/orders/{orderId}/payment` (J6): where its data comes from, how the VietQR code is drawn, the copy and save actions, cash instructions, states, and the payee's data. The QR component lives in `@mnd-market/ui` so the Mini App can reuse it in E02-T09.
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J6, §7, §12
**Related ADRs:** [ADR-001](001-storefront-architecture.md) D8, D12, D14; [ADR-002](002-shared-ui-package.md) D2; [ADR-003](003-backend-storefront-contracts.md) D5; [ADR-004](004-web-sign-in-session.md) D4, D5; [ADR-006](006-checkout-client-flow.md) D7
**Backend records relied on:** [backend ADR-047](../backend-api/adr/047-local-market-residential-mvp.md) D7, D8; [backend ADR-048](../backend-api/adr/048-market-buyer-storefront-client.md) D5, D6; backend E08-T06-B (built), E07-T18 and E08-T15 (approved, not built)

---

## 1. Problem

SAD §4 J6: show the VietQR image, the amount, the transfer reference, and "the stall will confirm"; show cash instructions for COD. There is no "I have paid" button (SAD §7).

Facts checked on 2026-11-24 (backend docs and source, read-only):

- **Built (E08-T06-B):** `GET /me/orders/{orderId}` (IAM human session only; an API key gets `403`). The response is `BuyerOrderDetail`:
  - `id`, `displayId`, `buyerStatus`, `currencyCode`;
  - `totals.total`;
  - `payment {providerId, state}`, where `state` is a `BuyerPaymentState`: `not_paid`, `awaiting`, `authorized`, `partially_authorized`, `pending_collection`, `partially_captured`, `captured`, `canceled`, `failed`;
  - `fulfillment {mode: DELIVERY | PICKUP, state}`, and `deliveryAddress`.
  - Another customer's order is `404`.
- **Not built (E08-T15, E07-T18):** `GET /orders/{orderId}/payment-instructions` returns "the VietQR payload and transfer reference" for a `vietqr_direct` order, else `404`. The payload is a NAPAS EMVCo **text string** (CRC16 included), not an image. No field names are documented, so we asked in **R13** (`MARKET-REQ-2026-11-24-payment-instructions-response.md`).
- ADR-004 D5: a reload signs the buyer out. Both order routes need the buyer's session.
- The buyer often pays on the same phone that shows the QR code, so they cannot scan it. They need to transfer by hand, or save the code as an image and open it from a banking app.

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | Data | **Read the order first** (user, 2026-11-24): `GET /me/orders/{orderId}`, through `shared-logic` `useOrder(orderId)`. It returns a small whitelist: `id`, `displayId`, `total`, `providerId`, `paymentState`, `buyerStatus`, `fulfillmentMode`. The delivery address and the lines are not read here (E02-T10). Only when `providerId` is `vietqr_direct` does the screen call `GET /orders/{orderId}/payment-instructions` (`usePaymentInstructions`, R13 shape behind a provisional mock). Both are in the in-memory query cache only. They refetch when the window regains focus, and on "Kiểm tra lại"; there is no polling. |
| D2 | Drawing the code | **On the client** (user, 2026-11-24), with **`uqr` 0.1.3** (MIT, no dependencies, ESM), pinned exactly, in `@mnd-market/ui`. `encode(qrPayload, { ecc: 'M' })` gives a module grid. React draws it as one SVG `<path>`: dark modules on white, with a 4-module quiet zone, in light **and** dark themes (scanners need dark on light). There is no `innerHTML`. The payload is passed **unchanged**; the client never parses, trims, or rebuilds it. A test decodes the drawn grid back with `jsqr` 1.4.0 (a dev dependency, Apache-2.0, tests only) and compares it with the mock payload. The library loads only with the lazy payment route. |
| D3 | What the VietQR screen shows | While `state` is `pending_collection`: the code (`role="img"`, labelled "Mã VietQR chuyển khoản <amount>"); the amount; the reference ("Nội dung chuyển khoản") with **"Sao chép"**; the payee's bank, account holder, and account number with **"Sao chép"**; **"Lưu ảnh mã QR"**; and "Gian hàng sẽ xác nhận khi nhận được tiền. Bạn không cần bấm gì thêm." The amount, reference, and payee come from the instructions response, as received. The order's display ID is shown as "Đơn hàng #<displayId>". Once `captured`: "Gian hàng đã xác nhận nhận tiền", and no code. Once `canceled`: "Đơn hàng đã huỷ", and no code. For any other state, a neutral "Đang xử lý" with "Kiểm tra lại". |
| D4 | Copy and save | "Sao chép" uses `navigator.clipboard.writeText`. Success is announced in a polite live region ("Đã sao chép"). When the clipboard is missing or refuses, the value appears selected in a read-only field with "Hãy sao chép thủ công". "Lưu ảnh mã QR" draws the same grid on a `<canvas>` and offers a PNG download (`vietqr-<displayId>.png`). The Mini App's save goes through ZMP in E02-T09. |
| D5 | Cash (`cod`) | No instructions call. Shown: "Thanh toán <total> bằng tiền mặt khi nhận món", then "Gian hàng giao tận nơi" or "Bạn đến gian hàng lấy món" from `fulfillmentMode`, and the same captured and canceled states. |
| D6 | Access and errors | Signed out (for example after a reload, ADR-004 D5): the screen explains and links to `signInPath('/orders/<id>/payment')`; nothing is requested. A `401` or `403` does the same. A `404` on the order: "Không tìm thấy đơn hàng". A `404` on the instructions for a VietQR order, or a malformed response (no payload, or the amount is not whole VND): "Chưa có thông tin chuyển khoản" with "Kiểm tra lại", and **no code is drawn**. Offline and other failures use the shared error state. |
| D7 | Payee data | The payee's account number and holder name belong to a household seller. They are shown only on this screen to the order's buyer. They are never logged, never put in a URL, a query key, or storage, and kept only in the query cache, under the same rule as the stall's Zalo ID (ADR-003 D6). The saved PNG holds only the code, which the payee data is already encoded in. R13 asks the backend to confirm, and to send `Cache-Control: no-store`. |
| D8 | Platforms | `buyer-web` gets the screen now. The `QrCode` component and the copy helper live in `@mnd-market/ui` (presentational, ADR-002 D2), and the data hooks in `shared-logic`, so E02-T09 adds the Mini App screen with ZMP save and copy. |

## 3. Deferred or Rejected

- **Deferred:**
  - A banking-app deep link (no backend contract; third-party link services rejected below).
  - Polling or push for the confirmation (Web Push is E02-T12).
  - The order lines and the delivery address on this screen (E02-T10).
  - The Mini App screen (E02-T09).
- **Rejected:**
  - An image from the backend (user, 2026-11-24).
  - A third-party QR image service or VietQR link generator: it would send the payee data to an outside host.
  - Building or editing the EMVCo payload on the client.
  - An "I have paid" button.
  - `qrcode` (node-qrcode): it pulls in `pngjs` and `yargs`.

## 4. Consequences

- **E02-T07** delivers D1–D8 on `buyer-web`. It uses the built `GET /me/orders/{orderId}` behind a mock of the same shape, and R13 behind a provisional mock with a valid EMVCo string for a fictional account.
- **New dependencies:** `uqr` 0.1.3 in `@mnd-market/ui`; `jsqr` 1.4.0 as a dev dependency.
- **SAD:** §4 J6, §5.4 (orders and payment instructions, mocks), §7, §9 (R13), §12 (payee data).
- Task IDs: E02-T07.
