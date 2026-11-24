# ADR Index

**Last Updated:** 2026-11-24 (ADR-001 approved; Epic 01 complete, E01-T01 to E01-T07; ADR-002 approved; ADR-003 approved; ADR-003 D2 delivered by E02-T13; E02-T01 cluster picker approved; E02-T02 home discovery approved; E02-T03 stall detail approved; ADR-004 approved; E02-T05 web sign-in approved; ADR-005 approved; E02-T04 cart ready for review).

Market ADR numbers are local to this repository. Backend records are cited as "backend ADR-NNN" and live in [`../backend-api/adr/INDEX.md`](../backend-api/adr/INDEX.md).

## Catalog

| ADR | Status | Scope | Key decisions | Implementation status |
|---|---|---|---|---|
| [001](001-storefront-architecture.md) Storefront architecture | APPROVED (2026-11-23); D2 superseded in part by [ADR-002](002-shared-ui-package.md) (package list); D4, D7, D8, D9, D10, D13 and §4 superseded in part by [ADR-003](003-backend-storefront-contracts.md); D5 superseded in part by [ADR-005](005-cart-client-contract.md) (guest token in storage) | Whole repository | D1 charter; D2 Yarn 1 monorepo with `apps/buyer-web`, `apps/buyer-zalo-app`, `packages/{api-client,shared-logic,styles}`; D4 backend contracts only, `{data, meta, errors}`, `X-API-Key`; D5 backend owns cart and prices; D6 stall-switch confirmation dialog; D7 Google on web, Zalo sign-in requested; D8 `cod` and `vietqr_direct`, QR from backend; D9 Contact via Zalo, no phone number; D10 backend statuses, buyer orders and notifications requested; D11 `at=HH:mm`; D12 Sass modules, self-hosted MDI subset; D13 Zalo secret dev/test only, never in bundles; D14 performance budgets | In progress: E01-T01 (workspace root), E01-T02 (styles, D12 tokens and self-hosted MDI), E01-T03 (api-client, D4 transport and D13 key guard), E01-T04 (shared-logic, D5 state, D6 switch rule, D11 market time), E01-T05 (buyer-web shell, D6 confirm dialog, D12 app style entry, D14 vendor chunks; AA contrast tokens per SAD §11), E01-T06 (buyer-zalo-app shell, D3 ZMP build, D13 no secret, D14 package 812 kB), and E01-T07 (D2 dependency direction enforced; D14 baseline: package within budget, buyer-web FCP 1,784 ms over budget per SAD §13) complete 2026-11-23; D11 `at=HH:mm` and the time-slot default chip delivered by E02-T02 (approved 2026-11-23) against a provisional listings mock (backend E19-T04); D9 no merchant phone on the stall page, delivered by E02-T03 (approved 2026-11-23; public profile fields only, provisional until E19-T04 and R8) |
| [002](002-shared-ui-package.md) Shared UI package | APPROVED (2026-11-23) | Layout and dependency direction for shared React DOM components; supersedes in part ADR-001 D2 | D1 `packages/ui` (`@mnd-market/ui`) with `Icon`, the loading, empty and error states, `ConfirmDialog` and `useConfirm`; D2 no SDK, router, stores or API calls; D3 apps → `ui` → `shared-logic` constants and `styles` Sass mixins; D4 `@mnd-market/ui/styles` after `@mnd-market/styles` in each app's style entry; D5 jsdom tests, `@mnd-market/ui/testing` for tests only | Complete 2026-11-23: E01-T06 (D1, D2, D4, D5), E01-T07 (D3 enforced by `scripts/check-dependencies.js`) |
| [003](003-backend-storefront-contracts.md) Backend storefront contracts | APPROVED (2026-11-23) | Adopts backend ADR-048–050 (answers to R1–R5); supersedes in part ADR-001 D4, D7, D8, D9, D10, D13 and §4 | D1 R1–R5 accepted, not built; D2 one storefront key `VITE_STOREFRONT_PUBLISHABLE_KEY`, cluster store without keys; D3 web `/api`, Mini App absolute URL and origin request; D4 Google at checkout, Zalo with optional phone, then `POST /me/customer`; D5 `signInRequired`, completion route, `buyerStatus` wording, no cancel; D6 Mini App `openChat`, web hint; D7 Web Push on the web only; D8 Zalo secret backend-only, redacted here | D2 delivered by E02-T13 (approved 2026-11-23: one configured `pk_` key, cluster store version 2, configuration error screen); E02-T01 (approved 2026-11-23) uses the cluster's `salesChannelId` and `regionId` from the picker, against a provisional mock; D3 base URL configuration delivered, the Mini App origin waits for R6; D1 and D8 applied in the records (`9cbfc5a`); D4 web part delivered by E02-T05 (approved 2026-11-24; ADR-004), the Zalo part waits for E02-T09; D5–D7 not started |
| [004](004-web-sign-in-session.md) Web sign-in and session | APPROVED (2026-11-23) | `buyer-web` sign-in; amends Storefront SAD §12 (one storage exception); moves the guest cart claim from E02-T05 to E02-T04 | D1 `oidc-client-ts` 3.5.0, Authorization Code + PKCE, full-page redirect to `/auth/callback`, in `buyer-web` only; D2 `VITE_OIDC_ISSUER`, `VITE_OIDC_CLIENT_ID`, sign-in optional per environment; D3 only `AUTHENTICATED` (bearer = `sessionToken` or the ID token), device OTP and TOTP explained, not handled; D4 tokens and customer ID in memory, `deviceToken` not kept, PKCE state in `sessionStorage` for the round trip only; D5 reload ends the session, 401 expires it, local sign-out; D6 `POST /me/customer` in `shared-logic`, reused by the Mini App; D7 claim in E02-T04; D8 no personal data shown | D1–D6, D8 delivered by E02-T05 (approved 2026-11-24); D7 with E02-T04 |
| [005](005-cart-client-contract.md) Cart client contract | APPROVED (2026-11-24) | Both apps' carts; supersedes in part ADR-001 D5 (guest token in storage); amends SAD §5.1, §6, §12 | D1 one cart per stall, guest (`POST /carts/guest`) or customer (`GET /carts/current`, `POST /carts`); D2 cart store v2 keeps `{cartId, guestToken}` per stall in storage; D3 cart read with items and totals (R10, provisional); D4 variants from listings (R11, provisional); D5 claim when `customerId` appears; D6 the stall-switch dialog forgets the old entry; D7 refusals by kind, offline read-only; D8 `/cart` and the nav item | D1–D8 delivered by E02-T04 (ready for review 2026-11-24) against the built cart routes, with R10 and R11 provisional |

## Backend Contracts Relied On

| Contract | Backend record | Used by | Status (2026-11-23) |
|---|---|---|---|
| Cluster, listing, stall reads | backend ADR-047 D3, D12, D13; Local Market SAD §8; E19-T04 | ADR-001 D4, D11 | Approved, not built |
| Stall cart rules and payment methods | backend ADR-047 D8; E07-T19 | ADR-001 D5, D6 | Approved, not built |
| VietQR payment instructions | backend ADR-047 D7; E07-T18 | ADR-001 D8 | Approved, not built |
| Google sign-in via OIDC | backend ADR-047 D16 | ADR-001 D7 | Configuration at the provider |
| `POST /auth/login` outcomes, self-registration, `POST /me/customer` | IAM SAD §9, §13, §16; backend ADR-049 D1, D5; E02-T24, E06-T13 | ADR-004 D3, D6 | Built |

## Backend Requests

| Request | For | Backend outcome |
|---|---|---|
| `MARKET-REQ-2026-11-23-storefront-client-registration.md` (R1) | ADR-001 D4 | Accepted: backend ADR-048 D1–D4 (2026-11-23); file deleted by the backend |
| `MARKET-REQ-2026-11-23-zalo-mini-app-sign-in.md` (R2) | ADR-001 D7 | Accepted: backend ADR-049 (2026-11-23); file deleted |
| `MARKET-REQ-2026-11-23-buyer-order-history.md` (R3) | ADR-001 D10 | Accepted: backend ADR-048 D5, D6, D9, D11 (2026-11-23); file deleted |
| `MARKET-REQ-2026-11-23-order-status-notifications.md` (R4) | ADR-001 D10 | Accepted in part: backend ADR-050, Web Push; Zalo channel deferred (2026-11-23); file deleted |
| `MARKET-REQ-2026-11-23-stall-zalo-contact.md` (R5) | ADR-001 D9 | Accepted: backend ADR-048 D10 (2026-11-23); file deleted |
| `MARKET-REQ-2026-11-23-mini-app-origin.md` | ADR-003 D3 | Pending |
| `MARKET-REQ-2026-11-23-zalo-location-token.md` (R7) | E02-T01 (Mini App nearest first) | Pending |
| `MARKET-REQ-2026-11-23-stall-products.md` (R8) | ADR-001 D4 (stall products for J3, E02-T03) | Pending |
| `MARKET-REQ-2026-11-24-cart-read-lines.md` (R10) | ADR-005 D3 (cart lines and totals) | Pending |
| `MARKET-REQ-2026-11-24-listing-variants.md` (R11) | ADR-005 D4 (variants on listings) | Pending |
| `MARKET-REQ-2026-11-24-storefront-key-header.md` (R9) | ADR-003 D2 (key header; backend code reads only `Authorization: Bearer pk_…`) | Pending |

**Correction note (2026-11-23):** ADR-001 §4 links to the five request files above, which the backend deleted after recording its outcomes (backend ADR-016). ADR-001 is immutable, so the links stay as written. The outcomes are in this table and in the [backend outcomes summary](../specs/BACKEND_OUTCOMES_PROCESSING_SUMMARY.md).

The files are in `../backend-api/input/`. If one disappears, look for its outcome in the backend `adr/INDEX.md`.
