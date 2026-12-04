# ADR-034: Unparked Buyer Features (return reason, wallet entry, contact phones, search refinements)

**Status:** APPROVED (autopilot, 2026-12-04, run 34). The decision is the user's (`.rules/input/MARKET-DECISION-2026-12-04-unpark-four-buyer-features.md`, ~13:10). Autopilot decides only the minor defaults marked ASSUMPTION.
**Date:** 2026-12-04
**Supersedes in part:** [ADR-029](029-order-returns.md) D3 and D4 (no reason, no note) and its §2 deferred reason picker and per-line notes; [ADR-031](031-wallet-credit.md) D9 and its §2 deferred account-page entry; [ADR-030](030-storefront-search.md) §2 deferred result filters, price on a hit and region filter. The approved bodies stay as written (RULES §10).

## 1. Decisions

| # | Decision |
|---|---|
| D1 | **Return reason and note per line (both apps).** The form shows, per line with units above 0, a reason picker and an optional note. The five ids of the store seed V100 are kept in the client with Vietnamese labels, marked PROVISIONAL (the store has no reason list route): `retrsn_damaged` "Hàng bị hư hỏng", `retrsn_not_delivered` "Chưa nhận được hàng", `retrsn_wrong_item` "Giao sai hàng", `retrsn_not_as_described` "Không đúng mô tả", `retrsn_other` "Lý do khác". The body sends `lines[].reasonId` (max 200) and `lines[].note` (max 500, trimmed, omitted when empty). The store validates neither the existence of a reason nor requires one (`ReturnRequestBody`, `OrderReturnService`), and neither ADR-029 nor the SAD asks for one, so the picker is **optional** (ASSUMPTION (needs user confirmation)). The return detail shows the reason label for a line when the store's `items[].reasonId` is a known id; the note is not returned by the store, so it is never shown back. |
| D2 | **Wallet entry on the account page (both apps).** A row "Ví" with the balance from `GET /me/wallet` (the Epic 11 feature), loading, error and zero states, and a link to the wallet screen. Top-up, history and the hold countdown stay deferred (no backend routes). |
| D3 | **Buyer contact phones (both apps).** An account screen to list, add, edit, set primary, delete and verify by code, over the store's owner routes under `/customers/{customerId}/contact-phones` (store E06-T09, user decision S7). Rules come from the store's refusals, not only the client: C2 at most 2 per contact type, one primary; C3 an unverified number is saved and flagged "Chưa xác minh"; C4 no step-up for updates. Vietnamese numbers in +84 form through the existing phone utilities. The phone is the buyer's own data, shown only to the buyer on this screen; it is never logged and never stored beyond the query cache (ADR-001 D9 is about a merchant's phone and does not change). |
| D4 | **Search refinements.** Result filters, price on a hit and the region filter need fields the search hit does not have (backend ADR-087 D3). The market files one request (`MARKET-REQ-2026-12-04-search-refinements`) with the exact query parameters and hit fields. The brief is **blocked** on the store's answer. Nothing is built against fields the store has not accepted, and no PROVISIONAL mock is added for them; only parts that need no new field may be built. |

## 2. Deferred and rejected scope

Deferred: wallet top-up, history and hold countdown (D2); the search parts of D4 until the store answers; a reason list route and a note on the return read (the store sends neither). Rejected: a required reason (D1); a client-side cap or cache of the phone list beyond the query cache (D3).

## 3. Backend contracts

Built, no new request for D1 to D3: `POST /me/orders/{orderId}/returns` with `lines[].reasonId`, `lines[].note`; `GET /me/wallet`; the contact phone owner routes. D4: `MARKET-REQ-2026-12-04-search-refinements` (sent under `/contracts/backend-requests/`).

## 4. Tasks authorized

[Epic 12](../tasks/12-unparked-buyer-features.md): E12-T01 (return reason and note), E12-T02 (wallet entry), E12-T03 (contact phones), E12-T04 (search refinements, blocked).
