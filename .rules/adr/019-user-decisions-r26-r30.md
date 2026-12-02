# ADR-019: User Decisions on the Parked Requests R26 and R30

**Status:** APPROVED (autopilot, 2026-12-02). D1 and D2 are the user's decisions; D3 and D4 are autopilot design choices that follow from them, and the product choices among them are marked ASSUMPTION (needs user confirmation).
**Date:** 2026-12-02
**Scope:** The two questions that [ADR-018](018-backend-answers-2026-12-02.md) D3 and D6 left with the user (backend ADR-075 D10(a), D11 for R26; D8, D10(a)+(c) for R30), and what they change in [ADR-015](015-reviews-and-seller-rating-client.md) D10 and [ADR-017](017-booking-client.md) D2. It supersedes in part ADR-015 D10, ADR-017 D2 and ADR-018 D3, D6. The old bodies stay unchanged.
**Backend records relied on:** [backend ADR-075](../backend-api/adr/075-market-storefront-requests-2026-12-02.md) D8, D10, D11; backend ADR-047 (the local market; unchanged); backend ADR-069 (`reason` on refusals).
**Backend requests:** R35 booking-owned variant → resource lookup (`MARKET-REQ-2026-12-02-booking-variant-resource-lookup.md`, in `/contracts/backend-requests/`).
**Tasks:** [Epic 03](../tasks/completed/03-reviews-and-seller-rating.md) (E03-T06 deferred), [Epic 05](../tasks/completed/05-booking.md) (E05-T02 unblocked on a provisional mock)

---

## 1. Decisions

| # | Decision | Detail |
|---|---|---|
| D1 | R30: option B, bookable variants are sold in phase 1 | **User decision 2026-12-02:** the market does sell bookable variants (slots) on stall menus in phase 1. The storefront learns that a listing variant is bookable from a **booking-owned lookup route that it calls** (variant → `{resourceId, kind, durationMinutes}`), **not** from a `booking {…}` object on listing variants. `localmarket` gets no dependency on booking; backend ADR-047 is unchanged. This answers the parked R30 and backend ADR-075 D8, D10(a) and D10(c). |
| D2 | R26: option C, no listing rating in phase 1 | **User decision 2026-12-02:** a listing card shows no stall rating in phase 1. The stall page keeps the built rating summary (E03-T02). E03-T06 is deferred out of phase 1 (to phase 2). This answers the parked R26 and backend ADR-075 D10(a), D11. ADR-015 D10 stays as the design for phase 2. |
| D3 | The lookup is a new request, R35 | The route does not exist, so the client proposes it in R35 and builds E05-T02 on a **provisional mock** of the route as proposed (the pattern of ADR-013 and ADR-015). The backend owns the final route, query and response and may answer differently; the client then aligns in a follow-up task, and Epic 05 stays open until it does. |
| D4 | How the client uses the lookup | One batch call per stall menu page, with the IDs of the variants on screen; the result is server state (TanStack Query), keyed by the sorted variant IDs. A variant absent from the answer (or `null`) is ordinary and keeps "Thêm"; a present one shows "Chọn giờ" (ADR-017 D2 otherwise unchanged). A failed lookup degrades to ordinary variants plus a warning: the menu stays usable, and a booking variant would then be refused by the backend (`slotRequired`, ADR-017 D9), never charged. **ASSUMPTION (needs user confirmation):** a failed lookup does not block the menu. |

## 2. Deferred and Rejected

- **Deferred:** the listing rating (E03-T06, phase 2).
- **Rejected:** `booking {…}` on listing variants (a `localmarket` → booking dependency, D1); guessing bookability from a variant title or category on the client.

## 3. Tasks Changed

E03-T06 moves to backlog as "Deferred: phase 2" and Epic 03 closes. E05-T02 is unblocked on the provisional R35 mock; Epic 05 closes only after the client matches the built route.
