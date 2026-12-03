# ADR-029: Order Returns in Both Apps

**Status:** APPROVED (autopilot, 2026-12-04, run 24). Decides no policy: the 7-day window, the refund to the original payment method and restock after inspection are user decision 26d (backend note `2026-12-04-order-returns-routes.md`). The client defaults D1, D3, D4 and D6 are confirmed by user decision 2026-12-03 (H).
**Date:** 2026-12-04
**Backend records relied on:** the built routes `POST /me/orders/{orderId}/returns`, `GET /me/orders/{orderId}/returns`, `POST /me/returns/{returnId}/cancel` (store-api `OrderReturnController`, `OrderReturnService`; backend run 33, E08-T04 / E08-T06). Nothing new is requested. Wallet credit (`PUT`/`DELETE /carts/{id}/wallet-credit`, backend E07-T04) is **not** adopted: see D9.

## 1. Decisions

| # | Decision |
|---|---|
| D1 | The order detail (both apps) gets a "Trả hàng" section for a signed-in buyer. It reads `GET /me/orders/{orderId}/returns` and shows the section only for an order whose `buyerStatus` is `completed` (only a delivered order can have a return, and a returned order stays completed; nothing is read for any other). confirmed by user decision 2026-12-03 (H): `completed` is the only status that shows the action; the backend decides "delivered" from its fulfillment, and an order closed without delivery is refused `409`. |
| D2 | The order read has no delivery date, so the client never computes the window. The section says "Bạn có thể yêu cầu trả hàng trong 7 ngày kể từ ngày nhận hàng." A `409` window-closed refusal hides the form and shows the explanation (D6). |
| D3 | The request form lists the order lines that have an `id`. Each line has a whole-number quantity field, 0 to the units not yet requested (ordered quantity minus the quantities of this order's returns that are not `canceled`). At least one line above 0 is required. One optional note (at most 500 characters, the backend limit) is sent on every line with a quantity. confirmed by user decision 2026-12-03 (H): one note for the whole request, not one per line. When no line has units left, the form is replaced by "Bạn đã gửi yêu cầu trả hàng cho tất cả sản phẩm." |
| D4 | `reasonId` is **not sent**. The backend stores a free `reasonId` string but has no buyer route that lists the reasons, so a reason picker would send values the backend cannot check. confirmed by user decision 2026-12-03 (H): no reason list in this run; revisit when a read route exists (MARKET-REQ then). |
| D5 | The returns list shows, oldest first as sent: "Yêu cầu #displayId", the status ("Đã gửi yêu cầu", "Đã nhận một phần", "Đã nhận hàng trả", "Đã hủy"), the request time, each line (title × requested units, and received and damaged units once inspected) and, when `refundAmount` is above 0, "Đã hoàn {amount}". A note says the refund goes to the original payment method and the stock is checked by the stall first. A `requested` return has a "Hủy yêu cầu" button behind a confirm dialog; the button is hidden for every other status (nothing may have been inspected). Cancel is clicked and awaited; the list is read again afterwards. |
| D6 | Refusals are worded from `errors[0].reason` first (`hasReason`), then the status. Names in the live store code (logged today, sent once store run 34 adds `reason`): `notFulfilled`, `windowClosed`, `quantityExceeded`, `notCancelable`, `noLines`, `lineInvalid`, `quantityInvalid`. The names in the note `returnNotDelivered`, `returnWindowClosed`, `returnQuantityExceeded`, `returnAlreadyInspected` are accepted as aliases. Today a `409` carries the message only, so a `409` without a known reason gets a generic per-action copy (PROVISIONAL, marked in code); a `404` is "not found", `400` "check the quantities", `401`/`403` sign in again. The English message text is never matched. |
| D7 | Data: return views live in the query cache under the order's key (dropped by the existing order cache reset), never in storage or logs. Only `id, orderId, displayId, status, refundAmount, requestedAt, receivedAt, items[id, lineItemId, quantity, receivedQuantity, damagedQuantity]` are read; the free `note` is never read back. The client sends no price and no amount (ADR-001 D5). |
| D8 | The dev/test mock follows the real contract (`mocks/returns.mock.js`): the three buyer routes, `404` for an unknown order or return, `409` refusals with the additive `reason` (marked provisional until store run 34 is committed), seeded orders for each state (see the mock header). |
| D9 | Wallet credit (backend E07-T04: `PUT`/`DELETE /carts/{id}/wallet-credit`, a 15-minute hold) was **blocked** in run 24 and is **UNBLOCKED by user decision 2026-12-03 (Q10 = a)**: store-api adds a balance read route and provider-free placement for a fully covered cart. Built under [ADR-031](031-wallet-credit.md). No wallet UI in run 24. |

## 2. Deferred and rejected scope

Deferred: a reason picker (D4); per-line notes (D3); the staff inspection UI (`mnd-admin-webapp`); wallet credit (D9); showing a return in the order list or in notifications; a client-side window countdown (needs a delivery date on the order read: a MARKET-REQ if the user wants it). Rejected: matching English refusal messages.

## 3. Tasks authorized

[Epic 09](../tasks/completed/09-order-returns.md): E09-T01 (shared-logic, mock), E09-T02 (UI and both apps), E09-T03 (refusal copy), E09-T04 (stubbed e2e).
