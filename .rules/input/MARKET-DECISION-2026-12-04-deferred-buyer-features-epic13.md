# MARKET-DECISION 2026-12-04: unpark three groups of deferred buyer features (next storefront epic)

Source: the user, 2026-12-04 ~15:20 (session 17), answering "which deferred buyer features from the approved ADRs should the next market run build?". Selected: groups A, B and C below. NOT selected: ADR-030 search extras (product highlight on the stall page, suggestions while typing, recent searches) stay deferred.

## A. Order list and returns (amends market ADR-029 §2 Deferred)
- A1 Show a return (its status) in the buyer order list, not only on the order page.
- A2 Per-line notes on a return request (ADR-029 D3 deferred part).
- A3 Client-side return-window countdown. Needs a delivery date or the window end on the order read: if the store does not return it yet, file a MARKET-REQ.

## B. Wallet (amends market ADR-031 §2 Deferred)
- B1 Read-only wallet transaction history on the account page (top-up and withdrawal stay OUT of scope: payment provider / backend scope, not selected).
- B2 Client-side countdown of the wallet-credit hold. Needs the hold expiry on the read: MARKET-REQ if missing.

## C. Booking waitlist and tickets (amends market ADR-023 §3 Deferred and P4)
- C1 First-in-line hold for a waitlist (ADR-023 P4 option B; replaces "first to book wins" (P4 option A) once the store supports it). The hold duration is a product parameter: propose one with a recommendation as a numbered question; build behind the store's answer.
- C2 Ask the group size when joining a waitlist (replaces the fixed quantity of 1, ADR-023 D6 ASSUMPTION).
- C3 QR tickets for a booking on the buyer side. The staff check-in view belongs to mnd-admin-webapp (not in this decision; list it as a cross-module follow-up).
- Not selected (stay deferred): no-show forfeits, Zalo ZNS reminders, cancel reason codes, rating prompt after a booking.

## How to build
Market first: one new ADR (or ADR amendments) + epic, build every client-only part, file one MARKET-REQ per backend gap in `/contracts/backend-requests/`, park the parts that wait on the store (no PROVISIONAL mocks of unapproved backend shapes). The next store run builds the requests; the market run after it finishes the parked parts.
