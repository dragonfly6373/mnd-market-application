# ADR Quick Reference

**Last Updated:** 2026-11-27 (ADR-011 approved).

| Topic | What | How | Why | ADR |
|---|---|---|---|---|
| Layout | One Yarn 1 monorepo | `apps/buyer-web`, `apps/buyer-zalo-app`, `packages/api-client`, `packages/shared-logic`, `packages/styles`, `packages/ui` (ADR-002) | One source for data, state, and design on both platforms | 001 D2, 002 D1 (APPROVED) |
| Shared UI | One copy of shared components | `packages/ui`: `Icon`, states, `ConfirmDialog`/`useConfirm`, and their SCSS; no SDK, router, or data access | Both apps behave the same, including the D6 dialog | 002 D1–D5 (APPROVED) |
| Language | JavaScript, React 18 | Vite for web, ZMP CLI and `zmp-sdk` for Zalo; ESLint and Vitest | Low entry cost, fast builds | 001 D3 (APPROVED) |
| API | Backend contracts only | `api-client`; `{data, meta, errors}`; cluster `X-API-Key`; provisional mocks marked `*.mock.js` | The backend owns the market (backend ADR-047) | 001 D4 (APPROVED) |
| Cart | Backend owns lines and prices | One cart per stall; switching stall asks first (Keep / Start new) | No silent loss of a buyer's cart | 001 D5, D6 (APPROVED) |
| Sign-in | Google on web; Zalo requested | No SMS-code login | Backend ADR-029, ADR-047 D16 | 001 D7 (APPROVED) |
| Payment | `cod`, `vietqr_direct` | QR from `GET /orders/{id}/payment-instructions`; merchant confirms | The platform never moves money | 001 D8 (APPROVED) |
| Contact | Contact via Zalo | Backend contact handle; never show the phone number | Seller privacy | 001 D9 (APPROVED) |
| Styling | Sass modules and tokens | `@use` only; tokens in `packages/styles`; self-hosted MDI subset; no Tailwind or CDN | Consistency and bundle size | 001 D12 (APPROVED) |
| Backend answers | R1–R5 accepted, not built | One storefront key in config; Google sign-in at checkout; Zalo sign-in with optional phone; `buyerStatus` wording; Mini App `openChat`, web hint; Web Push on the web only | Backend ADR-048–050 | 003 D1–D8 (APPROVED) |
| Web sign-in | Backend OIDC issuer, in-memory session | `oidc-client-ts` redirect with PKCE; bearer = `sessionToken` or the ID token; then `POST /me/customer`; device OTP and TOTP only explained; a reload signs out | Backend contract as built; no token in storage | 004 D1–D8 (APPROVED) |
| Cart client | One cart per stall on the built routes | Guest token stored with the cart ID (cart store v2); cart read with items, totals and `paymentMethods` (backend ADR-056, built with E07-T21); variants from listings (backend ADR-057); claim at sign-in | The token must survive the sign-in redirect; the backend owns amounts | 005 D1–D8 (APPROVED) |
| Checkout | Details on the backend cart, then prepare and complete | `PUT /carts/{id}/fulfillment` (backend ADR-058, provisional) → `POST …/checkout {providerId}` → `POST …/checkout/complete {sessionId}`; sign-in on `403 signInRequired`; retry completion with the same session; a codeless `409` reads the cart (`fulfillment_missing` → details, else reset once); no buyer phone | The form survives the sign-in redirect without storing personal data; completion replays never duplicate an order | 006 D1–D8 (APPROVED) |
| Payment methods | Only what the cart offers | The cart read's `paymentMethods`, in its order, no fallback; none → "Gian hàng chưa nhận thanh toán lúc này…" and no submit; a codeless `409` with the provider missing from the re-read list → error on `providerId`, no reset | Checkout refuses any provider outside the list (backend E07-T21) | 011 D1–D2 (APPROVED); supersedes 006 D3 in part |
| Payment screen | Read the order, then draw the backend's VietQR payload unchanged | `GET /me/orders/{id}` → for `vietqr_direct`, `GET /orders/{id}/payment-instructions` (R13, provisional); `uqr` SVG in `ui` `QrCode`; copy with fallback, PNG save; cash instructions for `cod`; payee data in the query cache only | Banks scan a NAPAS EMVCo string; the buyer often pays on the same phone; no "I have paid" | 007 D1–D8 (APPROVED) |
| Stall profile | Delivery area, seating, staff-approved photos | "Giao trong <cluster>" from the modes; `dineIn` and `deliveryNote` (R14); `photos` approved by platform staff (R15); `ui` gallery and `<dialog>` viewer, no library | Trust for household stalls without stored flags that phase 1 makes constant | 008 D1–D6 (APPROVED) |
| Payment links | Banking-app links only from the backend | `bankApps` in the payment instructions (R16); text buttons by bank name; in-app browser hint with them; amount copy and a 300 px code now | Payee data never goes to a third party from the client; the backend owns the payload | 009 D1–D6 (APPROVED) |
| First paint | A static shell in `index.html` | Same class names as `AppLayout`; critical CSS built from `_frame.scss` and the tokens, inlined by a Vite plugin; main stylesheet applied by `main.jsx` before the first render | ADR-001 D14: the external CSS alone ended after 1.0 s; no server rendering | 010 D1–D6 |
| Secrets | None in clients | The Zalo secret belongs to the backend (`ZALO_MINI_APP_SECRET_KEY`); our dev copy redacted, still in commit `1d175eb`, so clean history before any shared push; rotate before production | Bundles are public | 001 D13, 003 D8 (APPROVED) |

## Current Input Boundary

- `input/StallProfile_Configuration.md`: processed 2026-11-25 into ADR-008 (APPROVED 2026-11-25); see [the processing summary](../specs/STALL_PROFILE_PROCESSING_SUMMARY.md). Plan [stall-profile-plan](../plans/stall-profile-plan.md) (APPROVED 2026-11-25). Removed 2026-11-25 (`git show c0b7f5a:.rules/input/StallProfile_Configuration.md`).
- `input/VietQR_DeepLink_Integration.md`: processed 2026-11-25 into ADR-009 (APPROVED 2026-11-25); see [the processing summary](../specs/VIETQR_DEEPLINK_PROCESSING_SUMMARY.md), which holds its plan. Removed 2026-11-25 (`git show c0b7f5a:.rules/input/VietQR_DeepLink_Integration.md`).
- `input/SAD_Storefront_Application.md`: processed 2026-11-23 into ADR-001 (APPROVED 2026-11-23); see [the processing summary](../specs/STOREFRONT_PROCESSING_SUMMARY.md). Plan and epics approved 2026-11-23; kept until it is committed locally and the user confirms removal.
