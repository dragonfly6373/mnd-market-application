# Deferred Buyer Features Input Processing Summary

**Source:** `.rules/input/MARKET-DECISION-2026-12-04-deferred-buyer-features-epic13.md` ("unpark three groups of deferred buyer features").
**Processed:** 2026-12-04, per RULES §6–§8 (autopilot run 37).
**Decision:** the user selected groups A, B and C; ADR-030 search extras stay deferred; top-up and withdrawal are out of scope; the C1 hold duration is a numbered question (ADR-035 Q1).
**Outputs:**
- [ADR-035](../adr/035-deferred-buyer-features.md) (APPROVED, autopilot);
- the [Storefront SAD](02-1_SAD_Storefront.md) (updated: J7, J11);
- the [implementation plan](../plans/deferred-buyer-features-plan.md);
- [Epic 13](../tasks/completed/13-deferred-buyer-features.md), E13-T01..T08;
- backend requests (under `/contracts/backend-requests/`): `MARKET-REQ-2026-12-04-order-return-window-end` (R43), `…-wallet-transaction-history` (R44), `…-wallet-hold-expiry` (R45), `…-waitlist-first-in-line-hold` (R46), `…-booking-ticket-token` (R47); all sent, no backend outcome yet.

**Input file status:** removed 2026-12-04 (run 38) after Epic 13 closed; readable at `git show 5dfc951:.rules/input/MARKET-DECISION-2026-12-04-deferred-buyer-features-epic13.md`.

## Mapping

| Proposal section | Disposition | Where |
|---|---|---|
| A1 return in the order list | **Adopted.** Built on the existing per-order route. | ADR-035 D1; E13-T01 |
| A2 per-line notes | **Already delivered** (ADR-034 D1). | ADR-035 D2; E13-T02 (no work) |
| A3 window countdown | **Adopted, built (run 38).** Needs the window end on the order read. | ADR-035 D3; E13-T03; R43 |
| B1 wallet history | **Adopted, built (run 38).** No route. | ADR-035 D4; E13-T04; R44 |
| B2 hold countdown | **Adopted, built (run 38).** No expiry on the read. | ADR-035 D5; E13-T05; R45 |
| C1 first-in-line hold | **Adopted, built (run 38).** Store waitlist is notify-only; duration is Q1. | ADR-035 D6; E13-T06; R46 |
| C2 group size | **Adopted.** The route already takes `quantity`. | ADR-035 D7; E13-T07 |
| C3 QR tickets | **Adopted, built (run 38).** No ticket token. | ADR-035 D8; E13-T08; R47 |
| ADR-030 search extras; no-show forfeits; ZNS reminders; cancel reason codes; rating prompt | **Deferred** (not selected). | ADR-035 §2 |
| Staff check-in view | **Out of scope** (`mnd-admin-webapp`). | ADR-035 D8 |

## Facts Checked Against the Sources (2026-12-04)

- "Delivery date or window end on the order read" → absent: `BuyerOrderDetail` and `BuyerOrderListItem` have no such field (`Fulfillment.deliveredAt` is not exposed).
- "Wallet history route" → absent: only `GET /me/wallet`; the ledger table exists. "Hold expiry on the wallet read" → absent: `heldAmount` only; `WalletHold.expiresAt` is stored.
- "First-in-line hold" → absent: `WaitlistView.holdExpiresAt` is always `null` (notify-only, backend ADR-082 D4).
- "`POST …/waitlist {quantity}` accepts more than 1" → yes: `@Min(1) @Max(100)`, refused above the slot's capacity with `invalidQuantity`.
- "Booking ticket token" → absent from `MyBooking`.
- "Returns in the order list" → no list route and no summary on the row; `GET /me/orders/{id}/returns` exists per order.
- "Per-line notes on a return" → already sent by E12-T01 (`lines[].note`).
- The store note `STORE-NOTE-2026-12-04-stall-self-delivery-fee.md` is covered by E02-T40 (ADR-032) and was moved to `/contracts/market-notes/processed/`.
