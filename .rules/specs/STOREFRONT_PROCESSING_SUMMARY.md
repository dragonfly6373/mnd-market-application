# Storefront Input Processing Summary

**Source:** `.rules/input/SAD_Storefront_Application.md` ("Customer Storefront Web & Mobile App Architecture Design Document").
**Processed:** 2026-11-22 to 2026-11-23, per RULES §6–§7.
**Decision (user, 2026-11-23):**
1. Keep the Zalo secret key in the input for development and testing (ADR-001 D13).
2. Send missing backend support as request files in `.rules/backend-api/input/`; everything else under `backend-api/` is read-only reference (ADR-001 §4).
3. Ask before clearing the cart when switching stall, with a confirmation dialog (ADR-001 D6).
4. Use Yarn and self-host the MDI icon font (ADR-001 D2, D12).
5. Replace the raw merchant phone number with "Contact via Zalo" (ADR-001 D9).

**Outputs:**
- [ADR-001](../adr/001-storefront-architecture.md) (APPROVED 2026-11-23);
- the [Storefront SAD](02-1_SAD_Storefront.md) (APPROVED 2026-11-23);
- the [implementation plan](../plans/storefront-plan.md) (APPROVED 2026-11-23);
- [Epic 01](../tasks/completed/01-monorepo-foundation.md) (COMPLETE 2026-11-23), E01-T01..T07, briefs in `tasks/completed/`; [Epic 02](../tasks/02-buyer-journey.md) (APPROVED 2026-11-23), E02-T01..T12;
- backend requests: the five `MARKET-REQ-2026-11-23-*` files listed in ADR-001 §4, all pending.

**Input file status:** kept in `.rules/input/`. Its ADR, spec, plan, and epics are approved (RULES §12 a, b); removal still needs a local commit of the file (E01-T01) and the user's confirmation (§12 c). It contains the development Zalo secret key by user decision; it must not be committed to a shared remote, and the key must be rotated before production.

## Mapping

| Proposal section | Disposition | Where |
|---|---|---|
| §1 Strategy: one JS codebase, web SPA and Zalo Mini App | **Adopted.** | ADR-001 D1, D2; SAD §1–§3 |
| §1 Principle 1: plain JavaScript, no TypeScript | **Adopted.** | ADR-001 D3 |
| §1 Principle 2: React 18 with Vite, no SSR | **Adopted.** SSR is deferred. | ADR-001 D3, §3 |
| §1 Principle 3: merchant system separate | **Adopted.** Matches backend ADR-047 D16. | ADR-001 D1 |
| §1 Principle 4: custom SCSS, MDI, no Tailwind | **Changed.** `@use` instead of `@import`; MDI self-hosted and subset (user decision). | ADR-001 D12; SAD §11 |
| §1 Principle 5: direct payment, no escrow | **Adopted.** Matches backend ADR-047 D7. | ADR-001 D8 |
| §1 Zalo app ID and secret key | **Changed.** App ID is public config; secret stays in the input for dev/test only, never in client code (user decision). | ADR-001 D13 |
| §2 Monorepo with npm or yarn workspaces | **Changed.** Yarn 1 (user decision on Yarn; default 1 on version); adds `packages/styles`; repository root instead of `my-buyer-platform/`. | ADR-001 D2, §5.1–5.2; SAD §2 |
| §2 Module responsibilities (Axios client, Zustand, TanStack Query) | **Adopted with changes.** The HTTP library is an implementation choice in `api-client`; the backend owns cart state. | ADR-001 D4, D5; SAD §5 |
| §3.1 Zalo one-touch sign-in | **Deferred** to backend request 2. | ADR-001 D7; MARKET-REQ zalo-mini-app-sign-in |
| §3.1 Google sign-in on web | **Adopted.** Backend OIDC provider. | ADR-001 D7 |
| §3.1 SMS OTP sign-in | **Rejected.** Removed by backend ADR-029. | ADR-001 D7 |
| §3.2 Cluster selection, `X-Cluster-ID` header | **Changed.** Cluster in the route path, cluster `X-API-Key`; key distribution requested. | ADR-001 D4; SAD §4 J1; MARKET-REQ storefront-client-registration |
| §3.3 Time-aware discovery | **Changed.** Backend filters by `at=HH:mm`; one contiguous four-slot table for headings. | ADR-001 D11, §5.3; SAD §5.3 |
| §3.3 Natural-language phrases | **Changed.** Sent as `q`; backend rule-based intent in its phase 2 (backend E19-T09). | ADR-001 D11 |
| §3.4 Merchant location detail | **Adopted.** Public location label. | SAD §4 J3, §8 |
| §3.4 Delivery or pickup | **Adopted.** Backend `SELF_DELIVERY` and pickup (backend ADR-047 D9). | SAD §4 J5 |
| §3.4 VietQR generated with bank details | **Changed.** Backend builds the QR; the client only displays it. | ADR-001 D8; SAD §7 |
| §3.5 Order statuses `PENDING → … → COMPLETED` | **Rejected.** Backend statuses, mapped to buyer wording. | ADR-001 D10; SAD §7 |
| §3.5 Order tracking | **Deferred** to backend request 3. | MARKET-REQ buyer-order-history |
| §3.5 ZNS and Web Push notifications | **Deferred** to backend request 4. | MARKET-REQ order-status-notifications |
| §4.1 SCSS directory structure | **Changed.** Shared package plus one app entry each. | SAD §11 |
| §4.2 Design tokens | **Changed.** Same palette, as CSS custom properties. | SAD §11 |
| §4.3 Mixins | **Adopted with changes.** `@use`, tokens. | SAD §11 |
| §4.4 MDI import from the package CSS | **Changed.** Vendored font, subset, no full stylesheet. | ADR-001 D12 |
| §5.1 Cart store with silent clear, client totals, `localStorage` | **Changed.** Backend cart per stall; confirmation dialog (user decision); IDs only in storage. | ADR-001 D5, D6; SAD §5.1, §6 |
| §5.2 Time context helper | **Changed.** Gaps removed; heading use only. | ADR-001 §5.3; SAD §5.3 |
| §6.1 `GET /api/v1/market/feed` | **Rejected.** Use backend Local Market SAD §8 routes. | ADR-001 D4; SAD §9 |
| §6.2 `POST /api/v1/market/orders` with client prices | **Rejected.** Use backend cart checkout. | ADR-001 D4, D5 |
| §6.2 `merchantContact.phone` | **Rejected.** Contact via Zalo (user decision). | ADR-001 D9; MARKET-REQ stall-zalo-contact |
| §7 Performance and deployment targets | **Adopted** as phase-gate checks. | ADR-001 D14; SAD §13 |

## Facts Checked Against the Sources (2026-11-22)

- This repository contains only a default `package.json`, and is not a git repository. Node 22.22.2 and Yarn 1.22.22 are installed; Corepack is not.
- Backend storefront routes are `/local-market/…` (backend Local Market SAD §8); no `/api/v1/market/*` route or `X-Cluster-ID` header exists. Only backend E19-T01 is built.
- The backend envelope is `{ data, meta, errors }` (`common/api/ApiResponse.java`).
- Backend `/carts` routes exist (guest cart with `X-API-Key`, line items, checkout, authorize); carts are per store, and a stall is a store (backend ADR-047 D2, D8).
- VietQR is `vietqr_direct` (backend E07-T18, open); the QR comes from `GET /orders/{orderId}/payment-instructions`.
- Backend order routes are staff-only (`/stores/{storeId}/orders…`); no buyer order read exists.
- Zalo sign-in is deferred (backend ADR-047 D16); passwordless SMS login was removed (backend ADR-029); notification dispatch (backend E15-T04) is open.
