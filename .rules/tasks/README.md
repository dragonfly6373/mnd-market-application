# Master Roadmap

**Last Updated:** 2026-11-24.

## Epic Index

| # | Epic | Status | Phase | Depends on |
|---|---|---|---|---|
| 01 | [Monorepo Foundation](completed/01-monorepo-foundation.md) | COMPLETE (2026-11-23) | A | ADR-001 (approved) |
| 02 | [Buyer Journey](02-buyer-journey.md) | APPROVED (2026-11-23); revised for ADR-003 (approved 2026-11-23) | B, C | Epic 01 (complete); backend E19-T02, E19-T04, E07-T18..T20, E08-T15, E06-T13 (Phase B); E02-T25, E08-T06-B, E19-T11, E15-T04/T08, E08-T16 (Phase C); R6–R11 |

Plan: [storefront-plan.md](../plans/storefront-plan.md).

## Backend Requests in Flight

| ID | File in `backend-api/input/` | Blocks | Outcome |
|---|---|---|---|
| R1 | `MARKET-REQ-2026-11-23-storefront-client-registration.md` | E02-T08 (real contracts for every phase 1 task) | Accepted: backend ADR-048 D1–D4 (2026-11-23); file deleted by the backend |
| R2 | `MARKET-REQ-2026-11-23-zalo-mini-app-sign-in.md` | E02-T09; Mini App checkout | Accepted: backend ADR-049 (2026-11-23); file deleted |
| R3 | `MARKET-REQ-2026-11-23-buyer-order-history.md` | E02-T10 | Accepted: backend ADR-048 D5, D6, D9, D11 (2026-11-23); file deleted |
| R4 | `MARKET-REQ-2026-11-23-order-status-notifications.md` | E02-T12 | Accepted in part: backend ADR-050, Web Push; Zalo channel deferred (2026-11-23); file deleted |
| R5 | `MARKET-REQ-2026-11-23-stall-zalo-contact.md` | E02-T11 | Accepted: backend ADR-048 D10 (2026-11-23); file deleted |
| R6 | `MARKET-REQ-2026-11-23-mini-app-origin.md` | the first Mini App task that calls a built backend route (E02-T01 uses the provisional mock) | Pending (ADR-003 D3) |
| R7 | `MARKET-REQ-2026-11-23-zalo-location-token.md` | E02-T01 follow-up: Mini App clusters nearest first (alphabetical until accepted) | Pending (E02-T01, user decision 2026-11-23) |
| R8 | `MARKET-REQ-2026-11-23-stall-products.md` | E02-T03 real contract: one stall's products (listings `stallId` filter) and `clusterId` on the stall profile (provisional mock until accepted); E02-T08 | Pending (E02-T03, user decision 2026-11-23) |
| R9 | `MARKET-REQ-2026-11-24-storefront-key-header.md` | E02-T08: the built backend reads the key only from `Authorization: Bearer pk_…`, not `X-API-Key` as documented and as our client sends (ADR-003 D2); anonymous calls get no credential | Pending (found in E02-T05; user approved the request 2026-11-24) |
| R10 | `MARKET-REQ-2026-11-24-cart-read-lines.md` | E02-T04 real contract: `GET /carts/{cartId}` with items and totals (provisional mock until accepted); E02-T08 | Pending (E02-T04, user decision 2026-11-24) |
| R11 | `MARKET-REQ-2026-11-24-listing-variants.md` | E02-T04 real contract: orderable `variants` on listing items (provisional mock until accepted); E02-T08 | Pending (E02-T04, user decision 2026-11-24) |

Check each outcome in the backend `adr/INDEX.md` at session start when a dependent task is next. The R1–R5 outcomes are adopted by [ADR-003](../adr/003-backend-storefront-contracts.md) (approved 2026-11-23); each Epic 02 task then names its backend tasks.

## Conflict Decisions

- Proposal vs backend ADR-047 (2026-11-23): the backend contract wins; see ADR-001 and the [processing summary](../specs/STOREFRONT_PROCESSING_SUMMARY.md).
- Storefront key header (2026-11-24): backend docs (`X-API-Key`) vs backend code (`Authorization: Bearer pk_…` only). The client keeps ADR-003 D2 (`X-API-Key`) until the backend answers R9; if the answer is option B, a new ADR supersedes ADR-003 D2 in part. Found in E02-T05; recorded in its brief.
