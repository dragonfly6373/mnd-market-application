# E02-T04 Cart and Stall-Switch Dialog (J4)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D5, D6; [ADR-003](../../adr/003-backend-storefront-contracts.md) D2; [ADR-004](../../adr/004-web-sign-in-session.md) D7 (guest cart claim); [ADR-005](../../adr/005-cart-client-contract.md) D1–D8 (approved 2026-11-24); [SAD](../../specs/02-1_SAD_Storefront.md) §4 J4, §5, §6
- **Backend Contracts:** `/carts` routes (built; guest carts with `X-Cart-Token`); guest cart claim `POST /carts/{cartId}/claim` (built, backend E07-T05); stall cart rules backend E07-T19 (approved, not built; [backend ADR-048](../../backend-api/adr/048-market-buyer-storefront-client.md) D7). **Blockers for the real contract:** R10 `MARKET-REQ-2026-11-24-cart-read-lines.md` and R11 `MARKET-REQ-2026-11-24-listing-variants.md` (pending; provisional mocks), R9 (key header)
- **Prerequisites:** E02-T03 (approved 2026-11-23, `0261e1d`); E02-T05 for the claim (approved 2026-11-24, `2e84b99`)
- **Status:** approved (2026-11-24)

## Objective
Guest and customer carts per stall, created in the selected cluster's `salesChannelId`; add, change quantity, remove; totals only from the backend; the ADR-001 D6 stall-switch dialog through `useConfirm` (`@mnd-market/ui`) with `needsStallSwitchConfirmation`. Cart IDs and the guest cart token kept per SAD §5.1/§12. When the session's `customerId` becomes available (E02-T05), claim each guest cart held (ADR-004 D7). Excludes checkout.

## Acceptance Criteria
- [x] The client never sends a price; every displayed amount comes from the latest backend cart
- [x] D6: adding from another stall with lines opens the dialog; Keep (initial focus), Escape, and backdrop change nothing; Start a new cart forgets the old cart and adds the item (unit and e2e)
- [x] Signing in claims the guest carts held: the claimed or merged cart replaces the guest cart's ID, and the guest token is forgotten (unit test)
- [x] Backend refusals (stall closed, out of stock) show by error kind; offline keeps the last cart read-only
- [x] axe clean; 360 px on both apps
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [x] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [x] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-24 (Session 1)
- **Verified:**
  - Activated by the user (E02-T04 selected 2026-11-24).
  - Prerequisites: E02-T03 approved (`0261e1d`); E02-T05 approved 2026-11-24 (`2e84b99`), whose close-out and R9 are uncommitted and go into this task's first commit.
  - Backend, read 2026-11-24 (Cart SAD; backend source read-only, `cart/api/CartController.java` and `cart/dto/*`):
    - Built:
      - `POST /carts/guest` `{storeId, regionId, salesChannelId}` → `{cart, accessToken}` (token returned once; `X-Cart-Token` afterwards);
      - `POST /carts` `{customerId, storeId, regionId, salesChannelId}` (signed in);
      - `GET /carts/current?customerId&storeId&regionId&salesChannelId`;
      - `GET /carts/{cartId}` → `CartResponse {id, customerId, storeId, regionId, salesChannelId, currencyCode, email, locale, completedAt}`;
      - `POST /carts/{cartId}/line-items` `{variantId, quantity}` → one `CartLineItemResponse {id, cartId, productId, variantId, title, quantity, unitPrice, currencyCode}`;
      - `PATCH …/line-items/{id}` `{quantity}`; `DELETE …/line-items/{id}` → `CartTotalsResponse`;
      - `POST /carts/{cartId}/recalculate` → `CartTotalsResponse {…, total, totalsComplete, incompleteReasons}`;
      - `POST /carts/{cartId}/claim` `{customerId}` with `X-Cart-Token` and the buyer's session.
    - **Gap 1:** no route returns a cart's lines. `GET /carts/{cartId}` has no items or totals, so after a reload (or the sign-in redirect) the client cannot show the cart from the backend.
    - **Gap 2:** a line needs a `variantId`, and the listing contract (E19-T04, provisional) names no variant.
    - Stall cart rules (E07-T19, `409 stallNotOperating`, `403 signInRequired`) are approved, not started. E19-T04 is not started.
    - R9 (key header) affects guest cart calls against the real backend.
  - Workspace: `main` at `2e84b99`, plus the uncommitted E02-T05 close-out and R9.
- **References Consulted:** ADR-001 D5, D6; ADR-003 D2; ADR-004 D7; SAD §4 J4, §5, §6, §12; Cart SAD §3.2 (cart access, claim), §8.1, §12; backend cart controller and DTOs; Local Market SAD §8.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Blockers/Decisions:** gaps 1 and 2 need backend requests, and the guest cart token needs a storage decision; all three go to the user with the startup statement.
- **Next:** startup statement, then wait for approval before editing.


### 2026-11-24 (Session 1, startup)
- **Blockers/Decisions:** the user answered the three activation questions (2026-11-24):
  - cart lines: write R10, and build against a provisional mock of `GET /carts/{cartId}` with items and totals;
  - variants: write R11 for orderable `variants` on listing items;
  - guest token: in `localStorage` with its cart ID.
  - Written: R10 and R11 in `backend-api/input/`, and [ADR-005](../../adr/005-cart-client-contract.md) (PROPOSED), which supersedes ADR-001 D5 in part.
- **Next:** user review of ADR-005; after approval, implement.

### 2026-11-24 (Session 1, ADR approved)
- **Blockers/Decisions:** the user approved ADR-005 ("Approved", 2026-11-24).
- **Next:** implement in `shared-logic` (cart store v2, cart API and hooks, claim, mocks), then `ui`, then both apps.

### 2026-11-24 (Session 1, implementation)
- **Hypothesis:** the first add from a stall creates exactly one cart in the cluster's channel and region for the stall's store (guest or customer), sends only a variant ID and quantity, and the next read shows the backend's lines and totals. The guest token is stored with the cart and sent only as a header. Adding from another stall with lines asks first. Signing in claims every guest cart held. Discriminating checks: the tests below and the mutations.
- **Verified** (Node 22.22.2, from the repository root):
  - `yarn lint`: clean.
  - `yarn test`: 35 files, 303 tests passed (285 before).
    - **Changed:**
      - `stores/stores.test.js`: cart store version 2 with the token kept, claimed, and forgotten with "start a new cart"; version 1 dropped; malformed entries cleaned; the session token never written;
      - `listings.test.js`: R11 variants, whole VND only;
      - `SignIn.test.jsx`: the expiry test now uses a guest cart that the backend knows, because a refused cart is forgotten (ADR-005 D3).
    - **New** `shared-logic/src/carts/carts.test.js`:
      - the guest cart in the right scope;
      - the token on every later request and never in a URL;
      - line bodies `{variantId, quantity}` only;
      - change and remove;
      - a lost cart replaced once;
      - `stallNotOperating` passed on, with the cart kept;
      - the signed-in current-or-new cart, with the session and no token;
      - the claim: converted, merged (quantities summed), refused (forgotten), network failure (kept);
      - `toCart` edge cases.
    - **New** `ui/src/components/Cart.test.jsx`:
      - `AddToCart` with a single variant, with several (the `<select>` and prices), with none, and disabled;
      - `CartView`: lines, steppers, remove, totals; offline read-only; empty; the closed-stall refusal copy;
      - the D6 dialog wording;
      - axe.
    - **New** `buyer-web/src/pages/Cart.test.jsx`:
      - stall → add a single and a variant product → nav "Giỏ hàng 2 món" → `/cart` with backend totals, +, remove, − to empty;
      - the D6 dialog: Keep focused, Keep and Escape change nothing, then "Tạo giỏ hàng mới" forgets the morning cart;
      - a closed stall disables its five add buttons; a `409 stallNotOperating` is explained;
      - the claim at sign-in, with the stored token and the bearer, then the cart read without the token.
    - **New** `buyer-zalo-app/src/pages/Cart.test.jsx`: under `/zapps/42`, add twice, nav count and link, the cart page totals, axe.
  - `yarn check:deps`: "Dependency direction OK."
  - `yarn build`: both apps built. No mock IDs (`cl_mock_`, `stl_mock_`, `tok_mock_`, `cart_mock_`, `var_mock_` …) in `dist` or `www`.
  - `yarn test:e2e`:
    - buyer-web 36 passed (34 before). New `e2e/cart.spec.js` at 10:15, phone-360 and desktop:
      - add a single product and a variant ("Ly lớn"), nav count, 360 px, axe;
      - the D6 dialog with Keep focused, axe, Escape;
      - `/cart` survives a reload (ID and token in storage), totals from the backend, + updates them, 360 px, axe;
      - storage holds only `mnd-market.cart` and `mnd-market.cluster`, and the token is in no request path;
      - "Tạo giỏ hàng mới" removes the old token from storage.
    - buyer-zalo-app 13 passed (12 before). New `e2e/cart.spec.js` at 21:15: add, nav link to `/zapps/<APP_ID>/cart`, 360 px, axe.
  - **Found by the browser checks and fixed:**
    - the listing grid's implicit column grew to the variant `<select>` width (2 px of sideways scroll at 360 px); fixed with `grid-template-columns: minmax(0, 1fr)`;
    - axe `label-content-name-mismatch` on the nav count: the count is now visible text with a visually hidden " món", and no `aria-label`. Chromium names the link "Giỏ hàng 2 món"; jsdom gives "Giỏ hàng2món", so the unit tests allow optional spaces.
  - **Found by the tests and fixed:** a read already in flight when a line is added was joined by the invalidation, so the nav count stayed at the empty cart. `refreshCart` now cancels before invalidating.
  - Screenshots looked at (360 px): the stall-switch dialog, the web cart, the Mini App cart.
  - Mutations, each caught and then reverted:
    - no cancel before the refresh (3 failures);
    - claim without the guest token (2);
    - "start a new cart" keeping the old entry (1);
    - a refused claim kept (1).
  - `git diff --check`: clean.
  - Not run: the real backend. The `/carts` routes are built, but R9 (key header), R10, R11 and E07-T19 decide the real behaviour; checked at E02-T08.
- **References Consulted:** ADR-001 D5, D6; ADR-004 D7; ADR-005; Cart SAD §3.2, §8.1, §12; backend `CartController`, `cart/dto/*`, `CartService.getCurrentCart` (404 when none); SAD §4–§6, §12.
- **Changes:**
  - `packages/shared-logic`:
    - `stores/cart-store.js` (version 2) and its tests;
    - new `src/carts/carts.js` with its test;
    - `listings/listings.js` (variants) and its test;
    - new `src/mocks/carts.mock.js`; `mocks/listings.mock.js` (variants, `MOCK_VARIANTS`); `mocks/index.js`; `index.js`.
  - `packages/ui`:
    - new `components/Cart.jsx` with its test, and `styles/_cart.scss`;
    - `Discovery.jsx` (`renderAction`); `states.jsx` (`ErrorState` `description`); `_discovery.scss` (the grid column); `styles/index.scss`; `index.js`.
  - Both apps:
    - `pages/StallPage.jsx` (ordering);
    - new `pages/CartPage.jsx` and `pages/Cart.test.jsx`;
    - `app/AppLayout.jsx` (cart nav item with count, `useGuestCartClaim`); `app/routes.jsx` (`cart`); `_layout.scss`;
    - new `e2e/cart.spec.js`.
    - buyer-web also: `SignIn.test.jsx`.
  - Records:
    - SAD §4 (routes, J4), §5.1, §5.4 (carts, mocks), §6 (rules 5, 6), §9 (rows), §12 (the guest token);
    - ADR-005 and `INDEX.md`; the epic line;
    - R10 and R11 in `backend-api/input/`.
- **Blockers/Decisions:**
  - Local choices:
    - the cart page shows the current stall's cart; other stalls' carts are not listed (ADR-005 deferred);
    - add-to-cart is disabled with a note for a stall of another cluster;
    - no checkout button until E02-T06.
  - Provisional: R10 (cart read), R11 (variants), E07-T19 codes; R9 (key header) for guest calls.
- **Next:** user review.

### 2026-11-24 (Session 1, backend recheck)
- **Verified** (read 2026-11-24: backend `adr/INDEX.md`, ADR-051, ADR-053, ADR-054, ADR-055, `tasks/README.md`, Epic 19, Local Market SAD §5, §8; `backend-api/input/`):
  - R8 accepted by backend ADR-051:
    - the `stallId` filter;
    - an empty page for an ineligible stall;
    - a closed stall's menu with `operatingAt: false`;
    - `clusterId` on the profile.
  - **New fact:** the cluster-wide list hides stalls not operating at `at` (D3), and items carry `stall.operatingNow` and `stall.operatingAt` (D4). Our `listings.mock.js` (E02-T02) still lists closed stalls in the cluster-wide list and has no `operatingAt`. The provisional mock no longer matches the accepted contract (RULES §9 rule 5); a correction is proposed to the user.
  - R9 and R6 accepted by backend ADR-053:
    - `X-API-Key` carries publishable keys, and a person's bearer wins (our client already complies; ADR-003 D2 stands);
    - CORS allows `X-API-Key` and `X-Cart-Token`;
    - the Mini App origin candidate is `https://h5.zdn.vn`, with the device confirmation ours (E02-T08).
    - Backend E02-T27 is active, and E10-T04-B is in backlog.
  - R7 accepted by backend ADR-054: `POST /local-market/clusters/nearby` with both Zalo tokens in the body (E02-T28 after E02-T25; E19-T12 after E19-T04; neither started).
  - Backend ADR-055 adds a local Keycloak dev stack (`mnd-store` realm, port 8180); the storefront client is deferred there.
  - R10 and R11 are still in `backend-api/input/` (not yet processed).
  - Not built yet: E19-T04, E07-T18, E07-T19, E19-T11, E19-T12, E02-T25, E02-T28.
- **Changes:** request outcomes in `tasks/README.md`, `adr/INDEX.md`, SAD §9.
- **Next:** user decision on the mock correction, then user review of E02-T04.

### 2026-11-24 (Session 1, mock aligned with backend ADR-051)
- **Decision:** the user chose to correct the listings mock now, inside E02-T04, and to add E02-T15 (Mini App nearest first) to Phase C (2026-11-24).
- **Changes:**
  - `mocks/listings.mock.js`:
    - the cluster-wide list keeps only stalls operating at `at` (D3); `stallId` still shows the whole menu (D2);
    - items carry `stall.operatingNow` (the mock server's clock) and `stall.operatingAt` (D4);
    - a fifth Ehome 3 stall, "Chè Cô Tư" (15:00–22:00, 10 snack dishes whose names do not fold to "banh"), keeps paging testable;
    - `listingRoutes` takes `now`.
  - `listings/listings.js`: `toListingCard()` reads `operatingAt`.
  - Tests:
    - `listings.test.js`: a fixed mock clock, paging at 17:00, and a new "only open stalls at 07:30" case;
    - `HomePage.test.jsx`: the coffee chip instead of rice at 07:30, paging and the search "suong sao" at 17:00, 5 dishes after clear and retry;
    - `e2e/discovery.spec.js`: noodles and "pho" at 12:30, paging at 17:00, the mock clock follows the test;
    - the Mini App `e2e/discovery.spec.js` uses a fixed mock clock;
    - `SignIn.test.jsx`: waits for the lazy `/sign-in` page before checking the location (a timing race seen once in a full run).
  - Records: SAD §5.4 (listing fields, mocks); Epic 02 and the plan (E02-T15); `tasks/README.md`.
- **Verified:**
  - `yarn lint` clean;
  - `yarn test` 304/304 three runs in a row;
  - `yarn build` both apps;
  - `yarn test:e2e` 36/36 web and 13/13 Mini App (Mini App discovery 1/1 again after the clock fix);
  - mutation: dropping the cluster-wide "operating at `at`" filter fails 6 tests, then reverted;
  - `git diff --check` clean.
- **Next:** user review of E02-T04.

### 2026-11-24 (Session 1, close)
- **Approved:** by the user on 2026-11-24 ("Approve E02-T04"). Commits `20b53a1` (cart) and `ff4b1a7` (listings mock aligned with backend ADR-051).
- **Open after close:**
  - R10 (cart read with lines and totals) and R11 (listing variants) are pending; `toCart()` and `toListingCard()` are checked against the answers.
  - Backend E07-T19 defines the real stall refusal codes (`stallNotOperating`, `signInRequired`); E02-T06 uses `signInRequired`.
  - The real backend run belongs to E02-T08 (after E02-T27 and E10-T04-B for the key header).
- **Next:** none; the user selected E02-T06.
