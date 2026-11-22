# ADR-001: The Storefront Is a Yarn Monorepo of a Web SPA and a Zalo Mini App on Backend Local Market Contracts

**Status:** APPROVED (2026-11-23). The user answered the five intake questions on 2026-11-23 (D6, D9, D12, D13, §4) and approved the record as written the same day, including the §5 defaults.
**Date:** 2026-11-23
**Scope:** The whole repository: charter, monorepo layout, tooling, backend integration, state, cart, sign-in, payment, buyer–seller contact, order tracking, discovery, styling, secrets, and performance budgets.
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md)
**Source:** input proposal `.rules/input/SAD_Storefront_Application.md`; mapping in [STOREFRONT_PROCESSING_SUMMARY](../specs/STOREFRONT_PROCESSING_SUMMARY.md)
**Backend records relied on:** [backend ADR-047](../backend-api/adr/047-local-market-residential-mvp.md) (local market), [backend Local Market SAD §8](../backend-api/specs/02-14_SAD_Local_Market.md) (routes), [backend ADR-029](../backend-api/adr/029-zalo-otp-verification-step-up.md) (phone verification), [backend ADR-040](../backend-api/adr/040-browser-origin-allow-list.md) (browser origins)

---

## 1. Problem

The repository is empty apart from a default `package.json`. The input proposes a buyer storefront for residential cluster markets, shipped as a React web SPA and a Zalo Mini App from one JavaScript codebase. The backend has since approved its own design for the same market (backend ADR-047), and several of the proposal's API, status, and payment details conflict with it.

Facts checked on 2026-11-22:

- **This repository.** Only `package.json` (npm defaults) exists. It is not a git repository. Node `v22.22.2` and Yarn `1.22.22` are installed; Corepack is not.
- **Backend market routes.** They are `/local-market/clusters`, `/local-market/clusters/{clusterId}`, `/local-market/clusters/{clusterId}/listings`, and `/local-market/stalls/{stallId}` (backend Local Market SAD §8), authenticated by the cluster channel's publishable key or an IAM identity. There is no `/api/v1/market/*` route and no `X-Cluster-ID` header. Only E19-T01 (module and schema) is built; the storefront routes are E19-T04, which is open.
- **Cart and checkout.** The backend cart is scoped to one store, and a stall is a store (backend ADR-047 D2, D8). Routes exist under `/carts` (`/carts/guest` with `X-API-Key`, `/carts/current`, `/{cartId}/line-items`, `/{cartId}/checkout`, `/{cartId}/checkout/authorize`). The backend prices every line; there is no order-submit route that takes client prices.
- **Response envelope.** `{ data, meta, errors }` (`mnd-store-api` `common/api/ApiResponse.java`), not `{ "status": "success" }`.
- **Payment.** VietQR is the offline provider `vietqr_direct` (backend E07-T18, open). The backend builds the NAPAS VietQR payload from the stall's payee account and serves it at `GET /orders/{orderId}/payment-instructions`. The merchant confirms receipt; the platform never moves money (backend ADR-047 D7).
- **Order statuses.** The backend keeps its existing order and fulfillment statuses and rejected the `PLACED → DELIVERED` shortcut (backend ADR-047 D8). The proposal's `PENDING → MERCHANT_ACCEPTED → DELIVERING → COMPLETED` does not exist.
- **Buyer order reads.** The backend has only staff order routes (`/stores/{storeId}/orders…`). No buyer "my orders" route exists.
- **Sign-in.** Google and Facebook sign-in are configured at the backend's OIDC provider. Zalo sign-in is deferred by backend ADR-047 D16. Passwordless SMS login was removed by backend ADR-029; Zalo phone verification exists.
- **Notifications.** Backend notification dispatch is E15-T04, open. No push or order-status message exists.
- **Contact.** A stall's location label is public (backend Local Market SAD §10). The backend defers in-app buyer–seller chat (backend ADR-047 §3). No stall contact field exists.
- **Proposal inconsistencies.** §3.3 defines two time windows (05:00–09:30, 15:30–20:00); §5.2 defines four with gaps (10:00–11:00 and 14:00–15:00 fall into `NIGHT`). §4 uses `@import`, which Sass has deprecated.

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | Charter | **Goal:** a buyer storefront for the backend's local market (backend ADR-047) on the web and inside Zalo, from one codebase. **Non-goals:** merchant and platform screens (they belong to `mnd-admin-webapp`, backend ADR-047 D16), holding or moving money, server-side rendering, TypeScript, multi-stall carts. **Success criteria:** the phase 1 buyer journey (choose a cluster → browse listings → open a stall → cart → checkout with VietQR or cash → see payment instructions) works on both platforms against accepted backend contracts, within the D14 budgets. |
| D2 | Repository layout | One **Yarn 1 (classic) workspace** monorepo at this repository's root (user decision on Yarn; 1.22.22 is installed): `apps/buyer-web`, `apps/buyer-zalo-app`, `packages/api-client`, `packages/shared-logic`, and **`packages/styles`** (shared tokens, mixins, and the self-hosted icon font, so both apps use one design source). The proposal's `my-buyer-platform/` folder name is not used. `package-lock.json` is not kept. |
| D3 | Language and tooling | Modern JavaScript (ES modules, JSX), no TypeScript. React 18 in both apps. `buyer-web` builds with Vite; `buyer-zalo-app` builds with the ZMP CLI and uses `zmp-sdk`. ESLint and Vitest are the lint and test tools in every workspace. Node 22. |
| D4 | Backend integration | All HTTP goes through `packages/api-client`. Routes, payloads, and statuses come only from accepted backend docs (backend Local Market SAD §8, cart and payment routes). The client reads the `{ data, meta, errors }` envelope. Storefront reads send the selected cluster's publishable key as `X-API-Key`. Anything not accepted by the backend is built behind a provisional mock marked in code and in the task brief. **Rejected:** `/api/v1/market/*`, `X-Cluster-ID`, the `status` envelope, and the proposal's example payloads. |
| D5 | State | `packages/shared-logic` holds client state in Zustand (selected cluster, session, the current cart ID per stall) and server state in TanStack Query. The backend owns the cart contents, prices, and totals; the client never sends a price and shows only backend totals. Browser storage keeps only the selected cluster and the cart pointer, never tokens or personal data. |
| D6 | Cart from another stall | **Confirmation dialog (user decision).** A cart belongs to one stall (backend ADR-047 D8). Adding an item from a different stall opens a dialog naming both stalls: **Keep current cart** (default focus; nothing changes) or **Start a new cart** (the app drops its pointer to the old cart and adds the item to a new cart for the new stall). The proposal's silent clear is rejected. |
| D7 | Sign-in | `buyer-web` signs in with Google through the backend's OIDC provider. `buyer-zalo-app` sign-in waits for backend Zalo sign-in ([MARKET-REQ zalo-mini-app-sign-in](../backend-api/input/MARKET-REQ-2026-11-23-zalo-mini-app-sign-in.md)). SMS-code login is rejected (backend ADR-029). Browsing and guest carts need no sign-in. |
| D8 | Payment | Only `cod` and `vietqr_direct`, as offered by the backend for a stall. The QR comes from `GET /orders/{orderId}/payment-instructions`; the app never builds a QR from bank details. The buyer cannot mark an order paid; the merchant confirms receipt. |
| D9 | Buyer–seller contact | **"Contact via Zalo" instead of a phone number (user decision).** The storefront never shows a merchant's raw phone number. A stall or order screen shows a **Contact via Zalo** button that opens a Zalo chat from a backend-provided contact handle (inside the Mini App through `zmp-sdk`, on the web through a Zalo link). Until the backend provides it ([MARKET-REQ stall-zalo-contact](../backend-api/input/MARKET-REQ-2026-11-23-stall-zalo-contact.md)), the button is not rendered and the stall's public location label is the only contact detail. |
| D10 | Order tracking and notifications | Order screens show the backend's order and fulfillment statuses, mapped to buyer wording in one table (SAD §7). The proposal's status values are rejected. The order list and detail, and order-status notifications by Zalo message and web push, wait for [MARKET-REQ buyer-order-history](../backend-api/input/MARKET-REQ-2026-11-23-buyer-order-history.md) and [MARKET-REQ order-status-notifications](../backend-api/input/MARKET-REQ-2026-11-23-order-status-notifications.md). |
| D11 | Time-aware discovery | Listings send `at=HH:mm` in `Asia/Ho_Chi_Minh`; the backend filters and (phase 2) ranks. The client's time slots only choose the home screen heading and default category chip, using one contiguous table (§5.3). Free-text phrases are sent as `q`; the client does no intent matching. |
| D12 | Styling and icons | SCSS with Sass modules (`@use`/`@forward`, never `@import`). Tokens are CSS custom properties defined once in `packages/styles`; components use tokens, not literal colours or spacing. No Tailwind, no UI component library, no CDN. **Material Design Icons are self-hosted (user decision):** the font files are vendored into `packages/styles`, and only the icons in use are emitted, to keep the Mini App inside its size budget. |
| D13 | Secrets and configuration | The Zalo app ID is public configuration. **The Zalo secret key stays in the input file for development and testing (user decision).** It is never placed in a `VITE_*` variable, in app source, in a bundle, or in a client config file, because Zalo's server-side token and phone exchanges belong to the backend. It must be rotated before production. Machine-local values go in a gitignored `local.env`. |
| D14 | Performance budgets | `buyer-web`: First Contentful Paint under 1.0 s on a mid-range phone over 4G. `buyer-zalo-app`: package under 3 MB and cold start under 1.2 s. They are measured at each phase gate; vendor code (`react`, `zustand`, `@tanstack/react-query`) is split from page chunks. |

## 3. Deferred or Rejected

- **Deferred:** multi-stall carts and one payment for several stalls; in-app chat; LLM search; server-side rendering and SEO pre-rendering; web push and Zalo notifications until the backend supports them; Zalo sign-in until the backend supports it.
- **Rejected:** the `POST /api/v1/market/orders` contract with client unit prices; the proposal's order statuses; `X-Cluster-ID`; the `{ "status": "success" }` envelope; a client-built VietQR; the silent cart clear; showing the merchant's phone number; SMS-code login; `@import`; loading MDI from a CDN; the two inconsistent time-slot tables.

## 4. Backend Requests Filed

All in `.rules/backend-api/input/`, dated 2026-11-23. They are proposals, not contracts:

1. [MARKET-REQ-2026-11-23-storefront-client-registration](../backend-api/input/MARKET-REQ-2026-11-23-storefront-client-registration.md): register this app as the buyer client that ADR-047 D16 left open (publishable keys per cluster, browser origins, how a storefront gets a cluster's key).
2. [MARKET-REQ-2026-11-23-zalo-mini-app-sign-in](../backend-api/input/MARKET-REQ-2026-11-23-zalo-mini-app-sign-in.md): buyer sign-in from the Zalo Mini App.
3. [MARKET-REQ-2026-11-23-buyer-order-history](../backend-api/input/MARKET-REQ-2026-11-23-buyer-order-history.md): the buyer's own order list and detail.
4. [MARKET-REQ-2026-11-23-order-status-notifications](../backend-api/input/MARKET-REQ-2026-11-23-order-status-notifications.md): order-status messages by Zalo and web push.
5. [MARKET-REQ-2026-11-23-stall-zalo-contact](../backend-api/input/MARKET-REQ-2026-11-23-stall-zalo-contact.md): a stall's Zalo contact handle instead of a phone number.

## 5. Approved Defaults

1. **Yarn 1 classic** rather than Yarn 4, because it is installed and Corepack is not.
2. **Shared styles package** (`packages/styles`, D2), not in the proposal.
3. **Time-slot headings** (D11): Morning 05:00–10:00, Lunch 10:00–14:00, Afternoon and evening 14:00–20:00, Night 20:00–05:00, local time.
4. **Vietnamese first.** UI text is Vietnamese; prices are VND with no decimals, formatted `35.000 ₫`.
5. **Mini App before Zalo sign-in.** The Mini App ships browse and guest cart first; checkout there needs sign-in, so it waits for request 2.
6. **ESLint and Vitest** as the lint and test tools (D3).

## 6. Consequences

- Most phase 1 screens depend on backend E19-T04 (listings), E07-T18 (VietQR) and E07-T19 (stall cart rules). Work before those land runs on provisional mocks, and each phase gate requires the real contract.
- Order tracking, notifications, Zalo sign-in, and Zalo contact cannot ship until the backend accepts the matching requests.
- Task IDs are allocated in the implementation plan (stage 3). This ADR authorizes no code until the plan and epic are approved and a task is activated.
- On approval, `RULES.md` §1 is updated to point to D1 and D13.
