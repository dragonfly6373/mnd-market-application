# E02-T30 Align Stall Hours, Order Lines and Stall Photos With the Built Backend

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (local only, no remote push)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md) D5 (buyer orders); [ADR-008](../../adr/008-stall-profile-capabilities.md) D3, D4 (stall photos); [SAD](../../specs/02-1_SAD_Storefront.md) §2 (CSP note), §4 J3, J7, §5.4 (mocks), §9
- **Backend Contracts:** all built or documented, nothing new to request:
  - [backend ADR-067](../../backend-api/adr/067-storefront-response-formats.md) D1 (our R18): `todayHours {opening, closing}` is `"HH:mm:ss"` in market time, a fraction only if stored, never `null` in phase 1; a client reads the first five characters as `HH:mm`.
  - [backend ADR-066](../../backend-api/adr/066-buyer-order-response-keys.md) D3, D4 (our R19): `items[].title` is the variant title when there is one, `productTitle` is the product name (`null` when not stored), `variantTitle` the option; show `productTitle`, falling back to `title`. Built by backend E08-T18 ([brief](../../backend-api/tasks/completed/E08-T18-buyer-order-line-product-title.md), approved 2026-11-27).
  - [backend ADR-063](../../backend-api/adr/063-stall-serving-area-photos.md) D10 and [ADR-064](../../backend-api/adr/064-public-stall-photo-renditions.md) D1–D6, built by backend E19-T16 ([brief](../../backend-api/tasks/completed/E19-T16-stall-photo-review-public-serving.md), approved 2026-11-27): `photos [{id, caption, url, width, height, sizes [{width, height, url}]}]`, URLs `<store.media.public-base-url>/local-market/stall-photos/{photoId}/{800|1600}`, the base URL `https` except `http://localhost`/`127.0.0.1` (dev default `http://localhost:8081`); the route is public, `image/jpeg`, `Cache-Control: public, max-age=86400`, `Cross-Origin-Resource-Policy: cross-origin`, `404` `no-store` otherwise.
- **Prerequisites:** E02-T03, E02-T10, E02-T18, E02-T22, E02-T29: approved
- **Status:** approved (2026-11-27)

## Objective
Fix the drift found in the 2026-11-27 backend recheck (Epic 02 notes), in `packages/shared-logic` (and `packages/ui` only if a fix needs it). Added by the user 2026-11-27.

1. **Stall hours (ADR-067 D1).** `toStallProfile()` (`stalls/stalls.js`) accepts only `HH:mm`, so the built backend's `"06:00:00"` is dropped and J3 shows no hours. Accept `HH:mm`, `HH:mm:ss` and `HH:mm:ss.fraction`, and keep `HH:mm` (the first five characters) for the screen. `stalls.mock.js` sends `HH:mm:ss`, as the backend does. Check that nothing else reads the profile's hours in another format (listings' `at` stays strict `HH:mm`, as an input).
2. **Order line name (ADR-066 D4).** `toOrderLine()` (`orders/orders.js`) shows `title`, which for every catalog order is the variant title, so the dish name is missing. Read `productTitle`, falling back to `title`, as the cart already does (`carts.js`, ADR-056 D2). `orders.mock.js` sends `title` = the variant title (else the product title), plus `productTitle` and `variantTitle`, as the backend does. The option is shown as today, exactly like the cart line (the cart does not hide an option that repeats the name).
3. **Stall photos (E19-T16).** Compare the E02-T18 photo mock and `toPhotos()` with the built route and profile. Already checked at activation: the path, the sizes, the `https`/localhost rule and `sizes` listing both renditions match. Remove the "not built" provisional notes, and record the development base URL (`http://localhost:8081`) and the CSP rule in SAD §2 and §9. **No CSP is added:** none exists yet (SAD §2), and `img-src` must allow `store.media.public-base-url` when one is written.

**Excluded:** any backend change; the Zalo-client checks of the photo host and `<dialog>` (E02-T08); a CSP.

## Acceptance Criteria
- [x] A profile with `todayHours {opening: "06:00:00", closing: "10:30:00"}` (and with a fraction) yields `{opening: "06:00", closing: "10:30"}`; `HH:mm` still works; malformed values (`"6:00"`, `"24:00:00"`, `"06:00:60"`) give `null`; unit tests.
- [x] The stall screen shows the hours from the mock in `HH:mm:ss` on both apps (existing browser checks pass unchanged).
- [x] An order line with `title: "Phần đặc biệt"`, `productTitle: "Cơm tấm"`, `variantTitle: "Phần đặc biệt"` shows "Cơm tấm" with the option "Phần đặc biệt"; a line with `productTitle: null` falls back to `title`; unit tests, and the order detail on both apps.
- [x] The photo mock and adapter are recorded as matching the built E19-T16 contract; no provisional note says "not built".
- [x] SAD §9 rows (R18, buyer orders, stall photos) and the `INDEX.md` implementation status updated.
- [x] `yarn test`, `yarn lint`, `yarn check:deps`, `yarn build`, `yarn test:e2e` (web and Zalo) pass.
- [x] No secrets or personal data added to code, bundles, logs or storage.

## Implementation Steps
- [x] Read the nearest tests (`stalls.test.js`, `orders` tests, `Orders.test.jsx`, the e2e order and stall specs)
- [x] Hypothesis 1: a five-character slice after a strict `HH:mm(:ss(.f+)?)?` match restores the hours with no UI change; check with a unit test fed `"06:00:00"`
- [x] Hypothesis 2: reading `productTitle || title` in `toOrderLine()` restores the dish name with no UI change; check with a unit test and the mock
- [x] Update the mocks, provisional comments, SAD §2, §9, `INDEX.md`; run the gates

## Session Notes & Progress Ledger
### 2026-11-27 (Session 1)
- **Verified:** brief written at activation (user instruction, 2026-11-27). Backend read: ADR-067 D1, ADR-066 D3–D4, E08-T18 and E19-T16 completed briefs (both approved), Local Market SAD §10 photos, the backend's `application*.properties` (`store.media.public-base-url`: empty in production, `http://localhost:8081` in dev). Local code read: `toStallProfile()` (`HHMM = /^([01]\d|2[0-3]):[0-5]\d$/`), `stalls.mock.js` (`todayHours: { opening: stall.opens, closing: stall.closes }`, `HH:mm`), `toOrderLine()` (reads `title` only), `orders.mock.js` `toLine()` (`title: variant.title`, the product name, unlike the backend), `carts.js` (already `productTitle || title`), `stalls.mock.js` photo URLs (`${MOCK_PHOTO_ORIGIN}/local-market/stall-photos/{id}/{800|1600}`, `sizes` both renditions), `apps/buyer-web/nginx/security-headers.conf` (no CSP).
- **References Consulted:** as above; Epic 02 notes 2026-11-27; E02-T18 and E02-T23 briefs.
- **Changes:** this brief; Epic 02 line; `tasks/README.md` "Last Updated".
- **Blockers/Decisions:** none; no `MARKET-REQ` needed. Photo comparison found no drift in shape.
- **Next:** user approval of the startup statement, then step 1 (read the nearest tests).

### 2026-11-27 (Session 1, implementation)
- **Verified:**
  - Red first: the new `stalls.test.js` hours test and the two `orders.test.js` line tests failed against the old code (`yarn vitest run packages/shared-logic/src/stalls packages/shared-logic/src/orders`: 3 failed, 37 passed), then passed after the fix.
  - `yarn test`: 50 files, 451/451 passed. `yarn lint`: pass. `yarn check:deps`: "Dependency direction OK." `yarn build`: pass (both apps). `yarn test:e2e`: 64/64 web, 20/20 Zalo (both at phone width, with `horizontalOverflow` and axe checks). `git diff --check`: pass. No secret or personal data in the added lines (grep of the code diff).
  - Hours: `"06:00:00"` → `06:00`, `"05:30:15.250"` → `05:30`, `HH:mm` still read; `6:00`, `24:00:00`, `06:60:00`, `06:00:60`, `06:00:0`, `06:00:00.`, `06:00:00Z`, a leading space, `null` and a number → `null`. The stall mock now sends `"HH:mm:ss"`, and the existing stall e2e checks ("Hôm nay mở cửa 10:00 – 14:00", "… 05:30 – 10:30") pass unchanged on both apps, so no UI change was needed.
  - Order lines: a mock order for `var_mock_06_2` returns `{title: "Phần đặc biệt", productTitle: "Cơm tấm sườn bì chả", variantTitle: "Phần đặc biệt"}`, and `fetchOrder()` names the line "Cơm tấm sườn bì chả" with the option "Phần đặc biệt". The order detail e2e checks (web and Zalo) now assert the line "Cơm gà xối mỡ 2 × …".
  - Photos: no shape drift against E19-T16 (see Session 1 above); only comments changed.
- **References Consulted:** backend ADR-066 D3, D4, ADR-067 D1, D4, E08-T18 and E19-T16 briefs, Local Market SAD §10; `carts.js` (the `productTitle || title` rule), `Cart.jsx`, `Orders.jsx`, `listings.mock.js`.
- **Changes:**
  - `packages/shared-logic/src/stalls/stalls.js`: `MARKET_TIME`, `toTodayHours()`; header now cites ADR-067 D1 and the built E19-T15/T16 photos (no "PROVISIONAL" for hours or photos).
  - `packages/shared-logic/src/orders/orders.js`: `toOrderLine()` reads `productTitle`, then `title`; header cites ADR-066 instead of "until the SAD lists them", and the R13 note says E07-T18 built, E08-T15 not built.
  - `packages/shared-logic/src/mocks/stalls.mock.js`: `todayHours` as `"HH:mm:ss"`; comments for ADR-067 D1–D2 and the built photo route.
  - `packages/shared-logic/src/mocks/orders.mock.js`: lines send `title` = the variant title (else the product), `productTitle`, `variantTitle`.
  - Tests: `stalls.test.js`, `orders.test.js`, `apps/buyer-web/e2e/orders.spec.js`, `apps/buyer-zalo-app/e2e/orders.spec.js`.
  - Records: SAD §9 (stall reads, photos, buyer orders, R18 rows), `adr/INDEX.md` (R18, R19 rows, "Last Updated"). SAD §2's CSP note already states the `img-src` rule; unchanged.
- **Blockers/Decisions:** none for this task. Two further mock-versus-backend differences, found while comparing and **outside this brief** (for the user to decide):
  1. Backend ADR-067 D4: `variants[].title` is always a non-blank string, but `listings.mock.js` gives every single-variant product `title: null`. Against the built backend, a single-variant dish's cart line and order line will show its variant title (whatever the merchant stored) as an option, for example "Cơm gà xối mỡ (Mặc định)". Whether to hide that option (only one variant, or the same text as the dish) is a product choice.
  2. The mock stall `stl_mock_sunview` is open 18:00–02:00, but backend V057 requires `closing > opening` (ADR-067 §1), so the built backend cannot have an overnight stall in phase 1.
- **Next:** user review (RULES §12).

### 2026-11-27 (closed)
- **Verified:** approved by the user 2026-11-27. Brief moved to `tasks/completed/`; Epic 02 line ticked; `adr/INDEX.md` and `tasks/README.md` updated.
- **Next:** the task commit, on the user's yes (RULES §12 step 4).

