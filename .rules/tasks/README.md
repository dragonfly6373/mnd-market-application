# Master Roadmap

**Last Updated:** 2026-11-23.

## Epic Index

| # | Epic | Status | Phase | Depends on |
|---|---|---|---|---|
| 01 | [Monorepo Foundation](01-monorepo-foundation.md) | APPROVED (2026-11-23) | A | ADR-001 (approved) |
| 02 | [Buyer Journey](02-buyer-journey.md) | APPROVED (2026-11-23) | B, C | Epic 01; backend requests R1–R5; backend E19-T02, E19-T04, E07-T18, E07-T19 |

Plan: [storefront-plan.md](../plans/storefront-plan.md).

## Backend Requests in Flight

| ID | File in `backend-api/input/` | Blocks | Outcome |
|---|---|---|---|
| R1 | `MARKET-REQ-2026-11-23-storefront-client-registration.md` | E02-T08 (real contracts for every phase 1 task) | Pending |
| R2 | `MARKET-REQ-2026-11-23-zalo-mini-app-sign-in.md` | E02-T09; Mini App checkout | Pending |
| R3 | `MARKET-REQ-2026-11-23-buyer-order-history.md` | E02-T10 | Pending |
| R4 | `MARKET-REQ-2026-11-23-order-status-notifications.md` | E02-T12 | Pending |
| R5 | `MARKET-REQ-2026-11-23-stall-zalo-contact.md` | E02-T11 | Pending |

Check each outcome in the backend `adr/INDEX.md` at session start when a dependent task is next.

## Conflict Decisions

- Proposal vs backend ADR-047 (2026-11-23): the backend contract wins; see ADR-001 and the [processing summary](../specs/STOREFRONT_PROCESSING_SUMMARY.md).
