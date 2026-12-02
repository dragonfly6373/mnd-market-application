# E03-T06 Listing Rating

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** none
- **Parent Epic:** [03-reviews-and-seller-rating.md](../completed/03-reviews-and-seller-rating.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-015](../../adr/015-reviews-and-seller-rating-client.md) D10; [ADR-019](../../adr/019-user-decisions-r26-r30.md) D2
- **Backend Contracts:** R26 (`stall.rating` on listing items), parked by backend ADR-075 D10(a), D11; no contract exists
- **Prerequisites:** a phase 2 decision to show a rating on listing cards, and a backend answer to a new request
- **Status:** backlog. **Deferred: phase 2 (user decision 2026-12-02).**

## Objective
`★ 4,6 (37)` on listing cards when the listing item carries `stall.rating {averageRating, ratingCount}` (ADR-015 D10). **Not built in phase 1:** the user decided on 2026-12-02 (R26 option C) that listing cards show no stall rating. The stall page keeps the built rating summary (E03-T02). Reopen only by a new user decision and a new backend request (R26's file is in `/contracts/backend-requests/processed/`).

## Acceptance Criteria
- [ ] Deferred; criteria are written when phase 2 opens this task.

## Implementation Steps
- [ ] Deferred.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 13)
- **Decisions:** moved to backlog as deferred by user decision 2026-12-02 ([ADR-019](../../adr/019-user-decisions-r26-r30.md) D2). No code was written.
- **Next:** none in phase 1.
