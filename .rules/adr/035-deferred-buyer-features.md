# ADR-035: Deferred Buyer Features (order list returns, wallet history, booking waitlist and tickets)

**Status:** APPROVED (autopilot, 2026-12-04, run 37). The decision is the user's (`.rules/input/MARKET-DECISION-2026-12-04-deferred-buyer-features-epic13.md`, ~15:20). Autopilot decides only the minor defaults marked ASSUMPTION; Q1 answered 2026-12-04: configurable on the store, default 15 minutes. Delivery: all decisions built (run 38, Epic 13 complete), see INDEX.
**Date:** 2026-12-04
**Amends (approved bodies stay as written, RULES §10):** [ADR-029](029-order-returns.md) §2 (deferred: return in the order list, per-line notes, window countdown); [ADR-031](031-wallet-credit.md) §2 (deferred: history, hold countdown); [ADR-023](023-booking-buyer-lifecycle.md) §3 (deferred: hold for the first in line, group size on a waitlist, QR tickets), P4 (option B replaces option A once built) and D6 (the fixed quantity of 1).

## 1. Decisions

Each decision was checked against the store code and `.rules/` in `mnd-store-api` (`sandbox/main`) on 2026-12-04.

| # | Item | Store today | Decision |
|---|---|---|---|
| D1 | **A1 return in the order list** | `GET /me/orders/{orderId}/returns` exists (one order); the list rows (`BuyerOrderListItem`) carry no return, and there is no list-all route. | **Built (E13-T01), no request.** A completed row reads the order's returns (the query key of the order page, so the cache is shared) and shows "Yêu cầu trả hàng #n" with the status badge. Rows that are not completed read nothing. CONFIRMED by user decision 2026-12-04 (run-37 answers): one read per completed row (at most 20 per page, read once, cached) is acceptable; a `returnSummary` on the list row or `GET /me/returns` would be cheaper, and the market asks for it only if the user prefers it (Q2). |
| D2 | **A2 per-line notes** | The request body takes `lines[].note` (built). | **Already delivered** by ADR-034 D1 and E12-T01 (reason and note per line). Recorded as E13-T02 with no work. The ADR-029 §2 deferred "per-line notes" is closed by ADR-034 D1. |
| D3 | **A3 return-window countdown** | `BuyerOrderDetail` has no delivery date or window end (`Fulfillment.deliveredAt` is not exposed); the window rule is in `OrderReturnService` (7 days, end of the 7th day, Asia/Ho_Chi_Minh). | **Parked, waiting on store:** `MARKET-REQ-2026-12-04-order-return-window-end` asks for `deliveredAt` and `returnWindowEndsAt` on the order read. The client never computes the window (ADR-029 D2 stands). E13-T03 shows "Còn N ngày để yêu cầu trả hàng" and hides the form when the instant has passed. |
| D4 | **B1 wallet history** | `GET /me/wallet` only; `WalletLedgerEntry` exists but no route reads it. | **Parked, waiting on store:** `MARKET-REQ-2026-12-04-wallet-transaction-history` (`GET /me/wallet/transactions`, paged, signed amounts). Read-only; top-up and withdrawal stay out of scope. E13-T04. |
| D5 | **B2 hold countdown** | `GET /me/wallet` returns `heldAmount` but no expiry (`WalletHold.expiresAt` is stored). | **Parked, waiting on store:** `MARKET-REQ-2026-12-04-wallet-hold-expiry` (`heldUntil`, the earliest live hold). E13-T05. |
| D6 | **C1 first-in-line hold** | The waitlist is notify-only (backend ADR-082 D4, P4 = A); `holdExpiresAt` is always `null`; no claim route. | **Parked, waiting on store:** `MARKET-REQ-2026-12-04-waitlist-first-in-line-hold` (offer, hold, claim route, reasons). P4 option A ("first to book wins", "Có chỗ rồi" with a link to the stall) stays until the store builds it. The hold duration is the user's decision (Q1). E13-T06. |
| D7 | **C2 group size on joining** | `POST …/waitlist {quantity}` accepts 1 to the slot's capacity (`WaitlistRequest`, `BookingWaitlistService.join`; `invalidQuantity` otherwise). | **Built (E13-T07), no request.** "Báo khi có chỗ" opens a group-size stepper first ("Số người trong nhóm"), then "Xác nhận chờ chỗ" sends the quantity. The availability read has no capacity, so the stepper is capped at 20 (`WAITLIST_GROUP_MAX`), CONFIRMED by user decision 2026-12-04 (Q3); a larger group is refused by the store with `invalidQuantity`, worded "Số người vượt quá sức chứa của giờ này…". |
| D8 | **C3 buyer QR ticket** | `MyBooking` has no ticket value; staff check-in is by `instanceId` after a roster lookup. | **Parked, waiting on store:** `MARKET-REQ-2026-12-04-booking-ticket-token` (opaque `ticket {token, expiresAt}`; a staff resolve route). The QR is drawn with the existing `QrCode` component (`uqr`, no new dependency). The staff scan and check-in view belongs to `mnd-admin-webapp` (cross-module follow-up, no admin note written). E13-T08. |

### Open product questions (numbered, with options)

- **Q1 (C1, ANSWERED 2026-12-04: configurable on the store, default 15 minutes): how long is a first-in-line offer held?** (a) 15 minutes, the same as a cart hold; (b) 30 minutes; (c) 2 hours. **Recommendation: (a)**, one duration everywhere, simplest to explain, and a longer hold wastes a place close to the slot start. The client shows the `holdExpiresAt` the store sends; no value is written in code.
- **Q2 (A1): per-row reads or a store change?** (a) keep the per-row read of completed orders (built); (b) ask the store for a `returnSummary` on the list row. **Recommendation: (a)** until it shows as slow on a real device.
- **Q3 (C2): cap of the group stepper?** (a) 20 (built); (b) read the slot capacity from the store (a request); (c) type any number up to the store's 100. **Recommendation: (a)**.

## 2. Deferred and rejected scope

Deferred (not selected by the user): ADR-030 search extras (product highlight on the stall page, suggestions while typing, recent searches); no-show forfeits, Zalo ZNS reminders, cancel reason codes, a rating prompt after a booking (ADR-023 §3). Rejected: any wallet top-up or withdrawal (payment provider, backend scope); a client-computed return window; a mock of a backend shape that does not exist (D3 to D6, D8).

## 3. Backend contracts

Built, no request: D1, D2, D7. Requests sent under `/contracts/backend-requests/` (all `MARKET-REQ-2026-12-04-…`): `order-return-window-end` (D3), `wallet-transaction-history` (D4), `wallet-hold-expiry` (D5), `waitlist-first-in-line-hold` (D6), `booking-ticket-token` (D8). Until each is accepted and built, its task stays parked and no PROVISIONAL mock is added.

## 4. Tasks authorized

[Epic 13](../tasks/completed/13-deferred-buyer-features.md): E13-T01 (A1), E13-T02 (A2, already delivered), E13-T03 (A3), E13-T04 (B1), E13-T05 (B2), E13-T06 (C1), E13-T07 (C2), E13-T08 (C3).
