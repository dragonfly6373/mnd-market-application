# MARKET-DECISION 2026-12-04: unpark four buyer features

Addressed to: mnd-market-application (copy for mnd-store-api: item 4 needs backend fields).
Decided by the user on 2026-12-04 (~13:10): build all four, in this order.

1. **Return reason and note per line** (ADR-029 deferred "reason picker, per-line notes"). The store already accepts
   `lines[].reasonId` (max 200) and `lines[].note` (max 500) on `POST /me/orders/{orderId}/returns`
   (`ReturnRequestBody`). Reasons seeded by store V100 (user decision S1): `retrsn_damaged`, `retrsn_not_delivered`,
   `retrsn_wrong_item`, `retrsn_not_as_described`, `retrsn_other`. There is no reason list route: the client keeps the
   five ids with Vietnamese labels (PROVISIONAL until a read route exists, if ever needed).
2. **Wallet entry on the account page** (ADR-031 deferred). Balance from the existing `GET /me/wallet`, with a link to
   the wallet screen. Top-up, history and hold countdown stay deferred (no backend routes).
3. **Buyer contact phones** (store E06-T09, user decision S7). Owner routes under `/customers/{customerId}/contact-phones`
   (list, create, update, set primary, delete, phone verification). C2 max 2 per contact type, one primary; C3
   unverified numbers are saved and flagged `unverified`; C4 no step-up for updates. Both apps.
4. **Search refinements** (ADR-030 deferred): result filters, price on a search hit, region filter. Needs new backend
   fields: the market files a MARKET-REQ to the store with the exact fields; build the client after the store answers.
