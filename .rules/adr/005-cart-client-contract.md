# ADR-005: Per-Stall Carts on the Built Cart Routes, With the Guest Token Kept in Browser Storage

**Status:** APPROVED (2026-11-24). The user answered the three activation questions of E02-T04 on 2026-11-24 (cart lines, variants, guest token), and approved this record as written the same day.
**Date:** 2026-11-24
**Scope:** How both apps create, read, change, and claim a stall's cart: which backend routes, what the client keeps and where, and how a variant is chosen. **Supersedes in part [ADR-001](001-storefront-architecture.md) D5**, the sentence "Browser storage keeps only the selected cluster and the cart pointer, never tokens or personal data": a guest cart's token is now also kept (D2). It amends the [Storefront SAD](../specs/02-1_SAD_Storefront.md) §5.1, §6 and §12.
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J4, §5.1, §6, §12
**Related ADRs:** [ADR-001](001-storefront-architecture.md) D5, D6; [ADR-003](003-backend-storefront-contracts.md) D2; [ADR-004](004-web-sign-in-session.md) D4, D7
**Backend records relied on:** [Cart SAD](../backend-api/specs/02-5_SAD_Cart_Checkout_Management.md) §3.2 (cart access, claim), §8.1, §12; backend E07-T05 (built), E07-T19 (approved, not built); [backend ADR-048](../backend-api/adr/048-market-buyer-storefront-client.md) D7; [Local Market SAD §8](../backend-api/specs/02-14_SAD_Local_Market.md)

---

## 1. Problem

ADR-001 D5 and D6 fix the rules (the backend owns lines and prices; one cart per stall; the stall-switch dialog), but not how the client talks to the built cart API, nor where a guest's cart credential lives.

Facts checked on 2026-11-24 (Cart SAD; backend source read-only, `cart/api/CartController.java` and `cart/dto/*`):

- **Guest cart:** `POST /carts/guest` `{storeId, regionId, salesChannelId}` returns `{cart, accessToken}`. The token (256-bit, stored hashed) is returned **once**; every later guest request sends it as `X-Cart-Token`. There is no expiry.
- **Customer cart:**
  - `POST /carts` `{customerId, storeId, regionId, salesChannelId}`, with the buyer's session.
  - `GET /carts/current?customerId&storeId&regionId&salesChannelId` returns the newest active cart.
- **Lines:**
  - `POST /carts/{id}/line-items` `{variantId, quantity}` and `PATCH …/{lineItemId}` `{quantity}` each return the one line.
  - `DELETE …/{lineItemId}` and `POST /carts/{id}/recalculate` return `CartTotalsResponse`.
- **Claim:** `POST /carts/{id}/claim` `{customerId}`, with the guest token and the buyer's session. It merges into the customer's active cart for the same region and channel, or converts the guest cart; the token is then invalid.
- **No line read:** `GET /carts/{id}` returns the cart header only, with no items or totals. Requested as **R10** (`MARKET-REQ-2026-11-24-cart-read-lines.md`).
- **No variant on listings:** a line needs a `variantId`, and the listing contract names none. Requested as **R11** (`MARKET-REQ-2026-11-24-listing-variants.md`).
- **The sign-in redirect (ADR-004 D1) reloads the page**, and ADR-004 D7 claims the guest carts afterwards. So a guest cart that lives only in memory would be lost exactly when it has to be claimed.
- Stall cart rules (`409 stallNotOperating`, `403 signInRequired`) arrive with E07-T19. The storefront key header is an open question (R9).

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | Which cart a stall uses | Each stall has at most one cart, created on the first add, in the selected cluster's `salesChannelId` and `regionId` and the stall's `storeId` (from its profile). **Signed out:** a guest cart (`POST /carts/guest`). **Signed in with a `customerId`:** the customer's current cart for that store, region, and channel (`GET /carts/current`), or a new one (`POST /carts`). The client sends variant IDs and quantities only (ADR-001 D5). |
| D2 | Where the guest token lives | **In browser storage, with its cart ID** (user, 2026-11-24): the cart store becomes `mnd-market.cart` version 2, `{ cartsByStall: { [stallId]: { cartId, guestToken \| null } }, currentStallId }`, in `localStorage` on the web and the Mini App's storage. The token is forgotten when the cart is claimed, replaced ("Start a new cart"), completed, or refused by the backend (`401`/`403`/`404`). It is never logged, put in a URL, or kept in the query cache. Version 1 data (IDs only, no token) is dropped, as no released build wrote it. **This supersedes ADR-001 D5 in part and adds the second exception to SAD §12** (the first is ADR-004 D4). Customer carts keep no token: the buyer's session is the credential. |
| D3 | Reading a cart | **`GET /carts/{cartId}` with `items` and `totals`, as requested in R10** (user, 2026-11-24), behind a provisional `carts.mock.js` until the backend answers. One adapter (`toCart()`) reads it. After each mutation, the cart query is invalidated and read again: every amount shown comes from the latest read, never from a client sum. |
| D4 | Choosing a variant | **From the listing item's `variants`, as requested in R11** (user, 2026-11-24), behind the provisional mock. A product with one orderable variant is added directly. With several, the buyer chooses before adding. A product without an orderable variant shows no add button. |
| D5 | Claim at sign-in (ADR-004 D7) | When the session's `customerId` appears, each stall entry holding a guest token is claimed once (`POST /carts/{id}/claim`). On success, the entry keeps the returned cart ID (the merged or converted cart) without a token. A `401`/`403`/`404` forgets that entry. A network or server failure keeps it, and the claim is tried again at the next sign-in or app start while signed in. |
| D6 | The stall-switch dialog (ADR-001 D6, unchanged) | Adding from another stall while the current stall's cart has lines (count from the latest cart read) asks first, through `useConfirm`. **Start a new cart** forgets the old stall's entry, token included (the backend cart is left as it is), and adds the item. |
| D7 | Refusals and offline | Mutation failures are shown by error kind. The stall rules' codes (`stallNotOperating`, `signInRequired`) get their own wording once E07-T19 defines them. Offline, the last cart read stays visible, read-only. |
| D8 | Screens | A cart route `/cart` and a "Giỏ hàng" navigation item with the line count. Add buttons on the stall page are disabled, with the header's reason, while the stall is not operating. |

## 3. Deferred or Rejected

- **Deferred:** several carts at once (one per stall remains possible in the store, but the UI shows the current stall's cart); a cart badge for other stalls; stock shown before adding (R11 open question).
- **Rejected:**
  - Keeping the guest token in memory only (it would be lost at the sign-in redirect).
  - `sessionStorage` (a closed tab would lose the cart).
  - Collecting lines from mutation responses instead of reading the cart (amounts would drift from the backend's).
  - Computing totals on the client.

## 4. Consequences

- **E02-T04** delivers D1–D8 against the built routes, with `carts.mock.js` (R10) and `variants` in `listings.mock.js` (R11) as provisional mocks.
- **SAD:** §4 J4, §5.1 (the cart store), §5.4 (the cart API), §6 (the claim and the variant choice), §9 (R10, R11), §12 (the guest token exception).
- **INDEX:** ADR-001 D5 is marked superseded in part by this ADR.
- **E02-T08** checks the cart against the real backend once R9, R10, and R11 are answered.
- Task IDs: E02-T04.
