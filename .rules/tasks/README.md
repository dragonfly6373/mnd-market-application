# Master Roadmap

**Last Updated:** 2026-11-24.

## Epic Index

| # | Epic | Status | Phase | Depends on |
|---|---|---|---|---|
| 01 | [Monorepo Foundation](completed/01-monorepo-foundation.md) | COMPLETE (2026-11-23) | A | ADR-001 (approved) |
| 02 | [Buyer Journey](02-buyer-journey.md) | APPROVED (2026-11-23); revised for ADR-003 (approved 2026-11-23) | B, C | Epic 01 (complete); backend E19-T02, E19-T04, E07-T18..T20, E08-T15, E06-T13 (Phase B); E02-T25, E08-T06-B, E19-T11, E15-T04/T08, E08-T16, E02-T28, E19-T12 (Phase C); R10, R11, R12 pending |

Plans: [storefront-plan.md](../plans/storefront-plan.md); [stall-profile-plan.md](../plans/stall-profile-plan.md) (APPROVED 2026-11-25, Epic 02 E02-T16..T18). E02-T19's plan is in the [VietQR deep link summary](../specs/VIETQR_DEEPLINK_PROCESSING_SUMMARY.md).

## Backend Requests in Flight

| ID | File in `backend-api/input/` | Blocks | Outcome |
|---|---|---|---|
| R1 | `MARKET-REQ-2026-11-23-storefront-client-registration.md` | E02-T08 (real contracts for every phase 1 task) | Accepted: backend ADR-048 D1–D4 (2026-11-23); file deleted by the backend |
| R2 | `MARKET-REQ-2026-11-23-zalo-mini-app-sign-in.md` | E02-T09; Mini App checkout | Accepted: backend ADR-049 (2026-11-23); file deleted |
| R3 | `MARKET-REQ-2026-11-23-buyer-order-history.md` | E02-T10 | Accepted: backend ADR-048 D5, D6, D9, D11 (2026-11-23); file deleted |
| R4 | `MARKET-REQ-2026-11-23-order-status-notifications.md` | E02-T12 | Accepted in part: backend ADR-050, Web Push; Zalo channel deferred (2026-11-23); file deleted |
| R5 | `MARKET-REQ-2026-11-23-stall-zalo-contact.md` | E02-T11 | Accepted: backend ADR-048 D10 (2026-11-23); file deleted |
| R6 | `MARKET-REQ-2026-11-23-mini-app-origin.md` | the first Mini App task that calls a built backend route (E02-T01 uses the provisional mock) | Accepted: backend ADR-053 D6 (2026-11-24): candidate `https://h5.zdn.vn` for every environment, set in deployment config; **we** confirm the `Origin` on a real Zalo client before the first Mini App task that calls the backend closes (E02-T08); file deleted by the backend |
| R7 | `MARKET-REQ-2026-11-23-zalo-location-token.md` | E02-T01 follow-up: Mini App clusters nearest first (alphabetical until accepted) | Accepted: backend ADR-054 (2026-11-24): `POST /local-market/clusters/nearby` `{zaloAccessToken, zaloLocationToken}`, no sign-in needed, `422 LOCATION_TOKEN_INVALID` / `503 LOCATION_UNAVAILABLE` → alphabetical; backend E02-T28 (after E02-T25) and E19-T12 (after E19-T04), not started; file deleted |
| R8 | `MARKET-REQ-2026-11-23-stall-products.md` | E02-T03 real contract: one stall's products (listings `stallId` filter) and `clusterId` on the stall profile (provisional mock until accepted); E02-T08 | Accepted: backend ADR-051 (2026-11-24): `stallId` filter, empty page (`200`) for an ineligible stall, a closed stall's menu shown with `operatingAt: false`, `clusterId` on the profile; **the cluster-wide list hides stalls not operating at `at`** (D3); built with E19-T04 (not started); file deleted |
| R9 | `MARKET-REQ-2026-11-24-storefront-key-header.md` | E02-T08: the built backend reads the key only from `Authorization: Bearer pk_…`, not `X-API-Key` as documented and as our client sends (ADR-003 D2); anonymous calls get no credential | Accepted: backend ADR-053 D1–D5 (2026-11-24): `X-API-Key` carries a publishable key, a person's bearer wins when both are sent, CORS allows `X-API-Key` and `X-Cart-Token`; our client already complies (ADR-003 D2 stands); backend E02-T27 (active) and E10-T04-B (backlog); file deleted |
| R10 | `MARKET-REQ-2026-11-24-cart-read-lines.md` | E02-T04 real contract: `GET /carts/{cartId}` with items and totals (provisional mock until accepted); E02-T08 | Accepted: backend ADR-056 (2026-11-24): the read, `/carts/current` and the claim return `items` (`title` is the variant's, else the product's; plus `productTitle`, `subtotal`), the stored `totals`, and `paymentMethods`; a completed cart stays readable with `paymentMethods: []`; built with backend E07-T21 (not started); mock aligned in E02-T06; file deleted |
| R11 | `MARKET-REQ-2026-11-24-listing-variants.md` | E02-T04 real contract: orderable `variants` on listing items (provisional mock until accepted); E02-T08 | Accepted: backend ADR-057 (2026-11-24): `variants [{id, title, price {amount, currencyCode}}]` on every listing item, as requested (our mock already matches); no stock; built with backend E19-T04 (not started); file deleted |
| R12 | `MARKET-REQ-2026-11-24-stall-checkout-details.md` | E02-T06 real contract: fulfillment mode, block and unit, note, and offered payment methods on the cart (provisional mock until accepted); E02-T08 | Accepted: backend ADR-058 (2026-11-24): `PUT /carts/{cartId}/fulfillment` as requested, block and unit at most 64 characters, a pickup with an address is `400` on `address`; **changed:** no details is the generic `409` with `incompleteReasons: ["fulfillment_missing"]` (not `fulfillmentRequired`), a new `409 fulfillmentModeUnavailable`, and at claim the guest's details replace the account cart's; no recipient phone, no delivery fee; built with backend E07-T22, E03-T13, E08-T17 (not started); mock and client aligned in E02-T06; file deleted |
| R13 | `MARKET-REQ-2026-11-24-payment-instructions-response.md` | E02-T07 real contract: the fields of `GET /orders/{orderId}/payment-instructions` (payload, amount, reference, payee, state), access, the states after confirmation or cancellation, `no-store` (provisional mock until answered); E02-T08 | Pending (E02-T07, user decision 2026-11-24) |
| R14 | `MARKET-REQ-2026-11-25-stall-dine-in-and-delivery-note.md` | E02-T17: `dineIn {available, seats}` and `deliveryNote` on the stall settings and the public profile (ADR-008 D2) | Pending (intake of `input/StallProfile_Configuration.md`, user decision 2026-11-25) |
| R15 | `MARKET-REQ-2026-11-25-stall-serving-area-photos.md` | E02-T18: stall photos uploaded by staff, metadata stripped, approved by platform staff, `photos` on the profile (ADR-008 D3) | Pending (same intake, user decision 2026-11-25) |
| R16 | `MARKET-REQ-2026-11-25-banking-app-links.md` | E02-T19: `bankApps [{id, name, url, fillsForm}]` in the payment instructions, built by Payment; extends R13 (ADR-009 D1) | Pending (intake of `input/VietQR_DeepLink_Integration.md`, user decision 2026-11-25) |

Check each outcome in the backend `adr/INDEX.md` at session start when a dependent task is next. The R1–R5 outcomes are adopted by [ADR-003](../adr/003-backend-storefront-contracts.md) (approved 2026-11-23); each Epic 02 task then names its backend tasks.

## Conflict Decisions

- Proposal vs backend ADR-047 (2026-11-23): the backend contract wins; see ADR-001 and the [processing summary](../specs/STOREFRONT_PROCESSING_SUMMARY.md).
- Storefront key header (2026-11-24): backend docs (`X-API-Key`) vs backend code (`Authorization: Bearer pk_…` only). **Resolved 2026-11-24 by backend ADR-053:** `X-API-Key` is accepted for publishable keys and a person's bearer wins; ADR-003 D2 stands, no client change. Live once backend E02-T27 and E10-T04-B are built.
