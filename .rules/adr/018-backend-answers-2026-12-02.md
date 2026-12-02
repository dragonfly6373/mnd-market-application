# ADR-018: The Backend's Answers to R25–R33 (Backend ADR-075)

**Status:** APPROVED (autopilot, 2026-12-02). It records a backend decision and adjusts our client decisions to it; D3 and D6 name two questions that stay with the user.
**Date:** 2026-12-02
**Scope:** The outcome of our nine requests of 2026-12-02 (R25–R33), and what it changes in [ADR-015](015-reviews-and-seller-rating-client.md), [ADR-016](016-post-delivery-surveys-client.md) and [ADR-017](017-booking-client.md). It supersedes in part ADR-015 D5 and D10, ADR-017 D2, D5 and D8, and the "provisional until R25/R26/R30" wording of the epics. The old bodies stay unchanged.
**Backend records relied on:** [backend ADR-075](../backend-api/adr/075-market-storefront-requests-2026-12-02.md) D1–D11 (APPROVED autopilot 2026-12-02); backend E08-T20, E16-T24, E16-T26 (built and approved 2026-12-02); E16-T25, E16-T27, E07-T25, E17-T12, E17-T13 (authorized, not built when this was written).
**Tasks:** [Epic 03](../tasks/completed/03-reviews-and-seller-rating.md), [Epic 04](../tasks/completed/04-post-delivery-surveys.md), [Epic 05](../tasks/completed/05-booking.md)

---

## 1. Decisions

| # | Decision | Detail |
|---|---|---|
| D1 | Contracts adopted | The backend answered all nine requests in one ADR; the files moved to `/contracts/backend-requests/processed/`. Outcomes: R25 answered differently (D2); R26 parked (D3); R27 built; R28, R29 authorized, not built; R30 parked for a user decision (D6); R31 authorized (D5); R32 reasons authorized (D5); R33 answered in part (D5). |
| D2 | Line reviews are not provisional any more (R25) | The built `BuyerOrderLine` has `id` (the `orderItemId`; E08-T20). The buyer's own reviews of an order come from `GET /me/reviews?orderId=` (E16-T26): `data` is a plain array of `{id, orderItemId, rating, title, body, status, version}`, `status` `published` or `hidden` (never the moderation reason); an unknown or foreign order is `[]`; a blank `orderId` is `400`. The embedded `items[].review` and `reviewable` are **not** added (backend D9): the client shows the review form for a `completed` order and lets `422 unverified` decide. This replaces ADR-015 D5's provisional keys; the client reads `items[].id` and joins the reviews to the lines by `orderItemId`. **ASSUMPTION (needs user confirmation, the backend's own):** the array is not wrapped. |
| D3 | Listing rating stays parked (R26) | The backend parks `stall.rating` on listing items behind its own user decision (backend D10(a): may `localmarket` call a feedback contract). ADR-015 D10 stays the design; E03-T06 is **blocked**, and the stall page keeps the built summary (E03-T02). **Question for the user:** does the listing card show a rating at all in phase 1? If yes, the backend decision D10(a) unblocks it. |
| D4 | Refusal reasons (R27, R29) | Review, seller-rating, report and vote refusals now carry the additive `reason` (E16-T24, built): `notFound, notOwner, unverified, duplicate, hidden, staleVersion, invalid, alreadyReported, ownReview, notIdentity`. The client already reads them first (ADR-015 D9, `feedbackProblem`); the mocks send them from E03-T04 on. Survey reasons (E16-T25) and the survey `field` on an invalid answer are authorized, not built: the survey client reads them when present (ADR-016 D12). |
| D5 | Booking facts (R31, R32, R33) | A booking line of the cart read will carry `booking {slotId, resourceId, startsAt, endsAt, holdExpiresAt}`, `null` on other lines (E07-T25); the hold lasts 15 minutes (backend ADR-043 D6); a booking line's quantity may change up to the slot's remaining capacity. Booking refusals carry `reason`: `slotRequired, slotOnOrdinaryVariant, bookingStoreMismatch, slotFull, slotClosed, slotNotFound, holdLapsed`, and availability `channelRequired, invalidWindow`; **`unknownRegion` (`400`) and `regionNotServed` (`422`) are `reason` values, not codes** (E17-T12). `MyBooking` gains `title` and `storeId` (E17-T13); **no `orderDisplayId`**: my bookings link to the order without its number. ADR-017 D3 reads the region refusals by `reason`; ADR-017 D8 shows `title` and the stall (found by `storeId`) and links the row to `/orders/{orderId}`. |
| D6 | Booking discovery is a user decision (R30) | The backend does not add `booking {…}` to listing variants: `localmarket` may not call booking, and the sources do not say whether a stall may sell slots. **Questions for the user:** (a) may a bookable variant be sold on a stall menu in phase 1? (b) if yes, which backend route tells the storefront a variant's `resourceId` (backend D10(a) opens the listing route; another option is a public `GET /booking/resources?variantId=`)? Until answered E05-T02 is **blocked** and Epic 05 cannot close. The E05-T01 adapters and mocks (availability, my bookings) do not depend on it. |
| D7 | Own survey response (R28) | Authorized as `GET`/`DELETE /me/feedback/surveys/{surveyId}/response` for `identified` responses (E16-T27, not built); the client keeps ADR-016 D11 (receipt code only) until built, then adds the by-account read in E04-T04 or a follow-up. |

## 2. Deferred and Rejected

- Deferred: the listing rating (D3), booking discovery (D6), the order display ID on my bookings.
- Rejected: reading `items[].review` (the backend does not add it).

## 3. Tasks Changed

E03-T04 is built on the real routes (no mock for the review state); E03-T06 and E05-T02 are blocked as above; the epics' notes say so.
