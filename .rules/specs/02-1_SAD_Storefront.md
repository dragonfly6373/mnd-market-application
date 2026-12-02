# System Architecture Document (SAD): Customer Storefront

**Status:** APPROVED (2026-11-23) with [ADR-001](../adr/001-storefront-architecture.md).
**Source:** `.rules/input/SAD_Storefront_Application.md`, as dispositioned in the [processing summary](STOREFRONT_PROCESSING_SUMMARY.md). Additions APPROVED 2026-11-25 with [ADR-008](../adr/008-stall-profile-capabilities.md) and [ADR-009](../adr/009-vietqr-payment-conveniences.md) (J3, J6, §7, §9, §12), from `input/StallProfile_Configuration.md` and `input/VietQR_DeepLink_Integration.md` ([summary](STALL_PROFILE_PROCESSING_SUMMARY.md), [summary](VIETQR_DEEPLINK_PROCESSING_SUMMARY.md)).

This spec covers the whole repository while it has one owner. Split it into one SAD per app or package (`02-2_SAD_…`) when a part needs its own contracts.

## 1. Overview

The storefront lets residents of a residential cluster buy from verified household stalls nearby. It runs as a web SPA (`apps/buyer-web`) and as a Zalo Mini App (`apps/buyer-zalo-app`), sharing all data access and business state. Merchants and platform staff use `mnd-admin-webapp`, not this app. The backend is `mnd-store-api` (backend ADR-047).

## 2. Repository Layout (ADR-001 D2, superseded in part by ADR-002)

```text
package.json                 Yarn 1 workspaces: packages/*, apps/* (nohoist: the Zalo app's vite)
apps/
  buyer-web/                 React 18 + Vite SPA
    index.html, vite.config.js, src/{main.jsx, app/, pages/, styles/}
  buyer-zalo-app/            React 18 + Vite + zmp-vite-plugin (ZMP CLI) + zmp-sdk
    app-config.json, vite.config.js, src/{main.jsx, app/, pages/, platform/, styles/}
packages/
  api-client/                HTTP client, envelope and error handling, endpoint functions
  shared-logic/              Zustand stores, TanStack Query hooks and keys, formatters, time slots
  styles/                    Tokens, mixins, base styles, self-hosted MDI font and icon subset
  ui/                        Shared React DOM components and their SCSS (ADR-002)
```

### Root scripts (E01-T01)

- `yarn lint` runs ESLint over the whole tree with the root `eslint.config.js`; workspaces extend it, not replace it.
- `yarn test` runs Vitest from the root `vitest.config.js`; tests are co-located as `src/**/*.test.{js,jsx}`. Scripts and packages run in the `node` project; each app is its own project, read from `apps/*/vite.config.js` (its `test` block sets jsdom and setup files) (E01-T05).
- `yarn test:e2e` runs each workspace's `test:e2e` script (Playwright in Chromium against the production build) (E01-T05).
- `yarn build` runs each workspace's own `build` script through `scripts/run-workspaces.js`, in the root `workspaces` order (`packages/*` before `apps/*`), then by name. A workspace without a `build` script is skipped.
- Tool versions are pinned exactly in the root `package.json`; Node 22 (`.nvmrc`, `engines`), Yarn 1.22.22 (`packageManager`).
- `workspaces` uses Yarn 1's object form so that `@mnd-market/buyer-zalo-app/vite` is not hoisted. The ZMP CLI loads Vite only from `apps/buyer-zalo-app/node_modules/vite` (E01-T06).
- `scripts/local-env.js` loads the root `local.env` for both apps' Vite configs; real environment variables win (E01-T06).

### Dependency direction

| From → To | `api-client` | `shared-logic` | `styles` | `ui` | an app |
|---|---|---|---|---|---|
| app | ✅ through `shared-logic` hooks only | ✅ | ✅ | ✅ | ❌ (apps never import each other) |
| `ui` (ADR-002) | ❌ | ✅ constants and helpers only | ✅ Sass mixins and breakpoints only | — | ❌ |
| `shared-logic` | ✅ | — | ❌ | ❌ | ❌ |
| `api-client` | — | ❌ | ❌ | ❌ | ❌ |
| `styles` | ❌ | ❌ | — | ❌ | ❌ |

Enforced by `scripts/check-dependencies.js` (E01-T07). `yarn check:deps` prints violations, and `yarn test` fails on any.
- It parses every workspace's `src/`: JavaScript with `espree`, and Sass `@use`/`@forward`. It also reads each `package.json` (`@mnd-market/*` dependencies).
- Beyond the table, it enforces these rules:
  - Apps use TanStack Query and Zustand only through `shared-logic`.
  - `ui` imports no hooks or providers from `shared-logic`.
  - `@mnd-market/ui/testing` may be used only from test files.
  - `zmp-sdk` is allowed only in `buyer-zalo-app`, and `react-router` only in apps.
  - Non-test code may use `react-dom` only in `ui` and the apps.
  - `api-client` source imports no library.
  - A relative import never leaves its workspace.
  - A new workspace must be given a role in the script, which is done through an ADR.

Packages contain no Zalo SDK or router code. Only `ui` contains React DOM components: presentational ones that take data and callbacks as props (ADR-002). Platform bindings live in each app and are passed into shared logic where needed. These include navigation, the app layout, sign-in, storage and opening a Zalo chat.

### `buyer-web` shell (E01-T05)

- `src/main.jsx` first checks the configuration with `resolveStorefrontConfig()` (§5.4, E02-T13). If it is unusable, it renders only `ConfigurationError` and does nothing else. Otherwise it awaits `initSharedLogic()`, then renders `<App router queryClient apiClient>`. It is the only file that imports the style entry `src/styles/main.scss`. Tests render `App` with `createMemoryRouter(routes)` and their own clients, with a test `pk_` key.
- `src/app/routes.jsx`: every page is a lazily loaded route (`lazy`), so each page is its own chunk. `AppLayout` holds the header, `<main id="main">`, a skip link, and the main navigation (`NAV_ITEMS`), which is a bottom bar below the tablet breakpoint and sits in the header from it. `RouteError` is the router's error element. Pages set their title with `usePageTitle()`.
- Shared components come from `@mnd-market/ui` (ADR-002, moved there in E01-T06):
  - `Icon` (decorative, `aria-hidden`);
  - `LoadingState` and `EmptyState`;
  - `ErrorState`, which picks its copy by error `kind`, offers a retry only where retrying helps, and shows the request ID for support but never the backend message;
  - `ConfirmDialog` with `useConfirm()` for the §6 stall-switch dialog;
  - `ConfigurationError` (E02-T13), the whole screen when the storefront key is missing or invalid.
- `vite.config.js` reads the root `local.env` (real environment variables win), proxies `^/api(/|$)` to `API_PROXY_TARGET`, and splits vendor code into `vendor-react` (React, React DOM, React Router) and `vendor-data` (TanStack Query, Zustand) (ADR-001 D14).
- Tests: Vitest with jsdom and Testing Library (`user-event` for keyboard), with `@mnd-market/ui/testing` running axe-core (WCAG 2.1 A/AA, colour contrast off in jsdom). `e2e/` runs Playwright at 360 × 740 and desktop width: no horizontal scroll, axe with colour contrast, self-hosted font only, and no request to another origin.
- `e2e/` builds three times (`playwright.config.js`), each with its own key, so `local.env` never changes what the checks see. The storefront build gets a placeholder `pk_` key. Two more builds, one with no key and one with a non-`pk_` key, go to `node_modules/.cache/` and must show only `ConfigurationError`: no API request, nothing stored, and the value never shown (E02-T13). Shared helpers are in `e2e/checks.js`.

### `buyer-web` container image (maintenance, 2026-11-23)

- **Build:** `docker build -f apps/buyer-web/Dockerfile --build-arg VITE_STOREFRONT_PUBLISHABLE_KEY=pk_... -t mnd-market/buyer-web .`, from the repository root, because the workspaces need the whole monorepo.
  - The first stage (`node:22-bookworm-slim`) runs `yarn install --frozen-lockfile` with every workspace manifest, then `yarn workspace @mnd-market/buyer-web build`.
  - `VITE_*` values are build arguments, because Vite compiles them into the bundle. They are all public (ADR-001 D13), and a secret must never be passed as one. The build fails without a `pk_` key. `VITE_API_BASE_URL` defaults to `/api`.
  - The root `.dockerignore` keeps `local.env`, `.env` files, `.rules/`, `.git`, installed modules and build output out of the build context.
- **Serve:** `nginxinc/nginx-unprivileged:1.28-alpine` runs as a non-root user on port 8080. `docker run -p 8080:8080 -e API_UPSTREAM=http://<backend>:8081 mnd-market/buyer-web`.
  - `API_UPSTREAM` is required. `nginx/05-check-api-upstream.sh` stops the container when it is missing, not `http(s)://`, or ends with `/`.
  - `nginx/default.conf.template` is rendered at start with envsubst, limited to `API_*` variables.
- **Routes** (`nginx/default.conf.template`):
  - `/api` and `/api/…` go to `API_UPSTREAM` with the prefix stripped, like the dev proxy (backend ADR-048 D3, D4). `Host` is the upstream's own name, as hosted backends require. The browser host and scheme travel in `X-Forwarded-Host` and `X-Forwarded-Proto`. Nginx adds no response headers to API responses.
  - `/assets/…`: hashed files, cached for a year (success only). A missing file is a 404, never `index.html`.
  - `/healthz` returns `ok` and backs the image `HEALTHCHECK`.
  - Any other path serves `index.html` with `Cache-Control: no-cache`, for client routes.
  - Every non-API response carries `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `X-Frame-Options: DENY`. Text responses are gzipped. The access log uses Nginx's default format, which records no request headers, so no token or key is logged.
- **Not yet decided:**
  - a Content-Security-Policy, which waits until the image hosts for listings are known. When it is written, `img-src` must allow the stall photo origin, `store.media.public-base-url` (backend ADR-064 D6; E02-T18 added no CSP);
  - TLS, which the load balancer in front is expected to terminate;
  - whether the backend's same-origin check reads `X-Forwarded-Host` (§14).

### `@mnd-market/ui` (ADR-002, E01-T06)

- `import { Icon, LoadingState, EmptyState, ErrorState, errorCopy, ConfirmDialog, useConfirm, ConfigurationError } from '@mnd-market/ui'`.
- `ConfigurationError({ problem })` renders its own `<main>` with an `h1`. It shows the problem code only when it is a `ConfigProblem` value, so it never prints a configured value.
- Styles: an app's style entry does `@use "@mnd-market/styles";` and then `@use "@mnd-market/ui/styles" as ui-styles;`. Both modules are named `styles`, so the second needs a namespace. The partials use tokens only; a test fails on a literal colour or a `:root` block.
- `@mnd-market/ui/testing` exports `axeViolations(container)`, for tests only.
- Tests run in the `ui` jsdom project (`packages/ui/vitest.config.js`).

### `buyer-zalo-app` shell (E01-T06)

- **Build:** `vite build`, which is what `zmp deploy` runs through `zmp-cli-core` `buildApp`.
  - `zmp-vite-plugin` gets `app-config.json` passed in. It emits `www/` with `base: './'`, ES2015 output, `[name].[hash].module.js` file names, and `www/app-config.json` listing `listCSS`, `listSyncJS` (the entry) and `listAsyncJS` (preloads).
  - The Zalo host page loads those files. `index.html` is used only by the local dev server.
  - Vendor chunks match buyer-web's, plus `vendor-zalo` for `zmp-sdk`.
- **Platform bindings** (`src/platform/zalo.js`):
  - `miniAppBasename()` returns `/zapps/<window.APP_ID>` for production builds and for the Zalo `DEVELOPMENT`, `TESTING` and `TESTING_LOCAL` environments. Otherwise it returns `window.BASE_PATH` or `''`. It never returns `/zapps/undefined`.
  - `selectStorage()` uses `zmp-sdk` `nativeStorage` when it answers, otherwise falls back to localStorage.
- **Layout:** Zalo draws the top bar from `app-config.json` (title, back button). Below it, since E02-T09 (ADR-012 D1), a slim account bar (`<header class="app-bar">`) holds only "Đăng nhập" or "Tài khoản" → "Đăng xuất"; then `<main>` and a fixed bottom navigation. It needs no skip link.
- **Zalo binding (E02-T09):** `platform/zalo.js` `zaloBinding` (`getAccessToken`, `getPhoneToken` from `zmp-sdk`, and `saveImage(blob)` through `saveImageToGallery`) reaches pages through `useZalo()` (`app/zalo.js`); `<App zalo>` takes a fake in tests. The sign-in browser checks run on a separate build whose `zmp-sdk/apis` is `e2e/zmp-sdk-stand-in.js` (`ZMP_SDK_STAND_IN=true`); the deploy build in `www/` never contains it.
- **Deploy:** `yarn workspace @mnd-market/buyer-zalo-app zmp:login`, then `deploy:dev` or `deploy:testing`.
  - The CLI reads `APP_ID` from `apps/buyer-zalo-app/.env` (see `.env.example`), and `zmp login` writes the `ZMP_TOKEN` credential there.
  - `.env` is gitignored and must never be committed. The Zalo app secret never goes there (ADR-001 D13).
- **zmp-sdk behaviour:** it treats `localhost` as its web simulator and `h5.zdn.vn/zapps/…` as Zalo. On any other origin, importing it leaves an unhandled `getAppInfo` rejection, so the browser checks serve the emulated host on `localhost`.
- **Tests:**
  - jsdom: basename, storage fallback, and shell rendering under the basename.
  - `e2e/`: builds `www/`, then serves it as the Zalo host does (`e2e/zalo-host.js`: a host page under `/zapps/test-app/` loading the `app-config.json` files). At 360 × 740 it checks for horizontal scroll, axe with colour contrast, navigation inside the basename, the font, other origins and console errors.
  - Configuration (E02-T13): `src/main.jsx` checks the configuration as buyer-web does. `e2e/builds.js` lists three builds: `www/` with a placeholder `pk_` key, and a no-key and a non-`pk_` build in `node_modules/.cache/`. `e2e/config.spec.js` checks that the last two show only `ConfigurationError`.
  - A deployed build needs `VITE_STOREFRONT_PUBLISHABLE_KEY` and the absolute `VITE_API_BASE_URL` of its environment (ADR-003 D2, D3), from the root `local.env` or the environment.

## 3. Platform Differences

| Concern | `buyer-web` | `buyer-zalo-app` |
|---|---|---|
| Sign-in | Google through the backend OIDC provider (D7) | Zalo sign-in, waiting for the backend request (D7) |
| Contact a stall | Zalo link from the backend contact handle (D9) | `zmp-sdk` chat from the backend contact handle (D9) |
| Notifications | Web Push, `/notifications` settings and `public/sw.js` (E02-T12, aligned with the built routes by E02-T35) | Zalo message, waiting for the backend request (D10) |
| Navigation | Browser router, shareable URLs | Mini App router |
| Location (J1) | Browser geolocation, asked only after a tap (E02-T01) | A `zmp-sdk` location token, asked only after a tap and converted by the backend (E02-T15, ADR-013; built by backend E02-T28 and E19-T12, aligned by E02-T34) |
| Build and release | `vite build`, static hosting: the Nginx image `apps/buyer-web/Dockerfile` (§2) | `zmp deploy` to the Zalo console |
| Budget (D14) | FCP < 1.0 s | Package < 3 MB, cold start < 1.2 s |

## 4. User Journeys and Screens

**Naming (user decision, 2026-11-23):** every path is in English. This covers client routes (`/clusters`, `/stalls/:stallId`), query parameters, and the requests we write to the backend. Only the text buyers read is in Vietnamese. Existing routes: `/` (home), `/clusters` (picker, E02-T01), `/stalls/:stallId` (stall detail, E02-T03), `/sign-in` and `/auth/callback` (web sign-in, E02-T05), `/cart` (E02-T04), `/checkout` (E02-T06), `/orders/:orderId/payment` (E02-T06; payment instructions since E02-T07), and `*` (not found).

| # | Journey | Screens | Backend contract |
|---|---|---|---|
| J1 | Choose a cluster | Cluster picker at `/clusters`, which home opens when no cluster is selected (E02-T01). Web: by name, or nearest first after the buyer taps "Dùng vị trí của tôi". Mini App (E02-T15, ADR-013): by name, or nearest first after the same tap, with a purpose line before it ("Chia sẻ vị trí để xem các chợ gần bạn trước. Vị trí chỉ dùng để sắp xếp danh sách, không được lưu lại."); `getLocation()`'s token and the buyer's access token go to `POST /local-market/clusters/nearby`; no distance shown; a declined prompt, or any failure (with "Thử lấy vị trí lại"), keeps the list by name. Changed from the web header or the Mini App home. | `GET /local-market/clusters?lat=&lng=` with the storefront key; each cluster has `salesChannelId`, `regionId` (backend ADR-048 D2; ADR-003 D2). `GET /local-market/clusters/{clusterId}` re-reads the selection. Provisional mock until backend E19-T04 |
| J2 | Discover | Home (E02-T02): cluster name, time-slot heading, search (`role="search"`, committed after a pause or on Enter), category chips ("Tất cả" first; the slot's default when none is chosen; while they load, three empty chip outlines keep the row's height, hidden from assistive technology and with no control; no row for a cluster without categories or after a failed read — E02-T20), delivery/pickup filter, listing cards with "Xem thêm". Filters live in the URL: `?q=&category=<id or all>&fulfillment=delivery\|pickup`. | `GET /local-market/clusters/{clusterId}/listings?q=&categoryId=&at=&fulfillment=&page=&limit=` (provisional mock until backend E19-T04); `GET /categories?channelId=` with the cluster's `salesChannelId` (built) |
| J3 | Stall detail | `/stalls/:stallId`, opened from the stall name on a listing card (E02-T03). Stall name, location label, today's hours, selling now ("Đang bán" / "Chưa mở bán"), fulfillment modes; a stall that is not selling says when it opens, and still shows its menu. Products ("Thực đơn") paged like the home listings, without the stall name and badge on each card. Contact via Zalo (§8, E02-T11, on the provisional stall mock): "Liên hệ qua Zalo" in the Mini App, a hint on the web, under the location label, here and on the order detail (J7). **Approved (ADR-008, 2026-11-25):** a self-delivering stall's mode reads "Giao trong <cluster name>", its own cluster's name (E02-T16, delivered 2026-11-25); dine-in and the stall's delivery note (E02-T17, R14, on the provisional mock): under the modes, the note as plain text (an icon and a hidden "Ghi chú giao hàng:" label, only for a self-delivering stall, wrapped so a long word never scrolls the page sideways), then "Có chỗ ngồi tại quầy · <n> chỗ", or "Có chỗ ngồi tại quầy" without a count, and nothing without seating; information only, no control. `toStallProfile` keeps `dineIn` as `{ seats }` (1–200 or `null`) or `null`, and drops a note outside backend ADR-062 D2 (over 160 characters, control characters); a gallery of staff-approved photos with a full-screen `<dialog>` viewer, built in `ui` with no library (E02-T18, R15, R17, on the provisional mock): `StallPhotos` under the header, a row of thumbnail buttons ("Xem ảnh lớn: <alt>") that scrolls sideways inside itself with snapping, each `<img>` lazy with the photo's `width`/`height` (a fixed row height, so nothing moves when images arrive) and a `srcset` of the 800 and 1600 renditions; alt text is the caption, else "Ảnh gian hàng <name>" (numbered when there are several); no row without photos. `PhotoViewer`: a native modal `<dialog>` named "Ảnh gian hàng <name>", the position "Ảnh 2 / 4" (polite), the caption, previous and next that **wrap around**, arrow keys, Escape, "Đóng" and the backdrop close it; focus starts on "Đóng", stays inside, and returns to the thumbnail of the photo on screen; the page behind does not scroll. The modal handling is shared with `ConfirmDialog` (`modal-dialog.js`). `toStallProfile` keeps at most 6 photos with an id, an `https` URL (`http` only on localhost, backend ADR-064 D6), positive sizes and a caption within ADR-063 D5. | Accepted (backend ADR-051); not built (E19-T04). The cluster-wide list hides stalls not operating at `at` (D3); items carry `stall.operatingAt` (D4) |
| J4 | Cart | **Stall page (E02-T04, ADR-005):** each product card has "Thêm" (aria-label "Thêm <dish> vào giỏ"), with a variant `<select>` when the product has several; disabled while the stall is not operating, or when it belongs to another cluster than the selected one ("Đổi chợ"); "Đã thêm … vào giỏ. Xem giỏ hàng" after an add; the stall-switch dialog (§6). **`/cart`:** the current stall's lines (title, variant, unit price), − / + steppers and remove, "Tạm tính" and "Tổng cộng" from the backend, "Món của <stall>" linking back; empty, loading, error, and offline read-only states. Navigation item "Giỏ hàng" with the item count (named "Giỏ hàng N món"). Checkout comes with E02-T06. | Built: `POST /carts/guest`, `POST /carts`, `GET /carts/current`, line add/change/remove, `POST /carts/{id}/claim`. Provisional: `GET /carts/{id}` with `items` and `totals` (R10); listing `variants` (R11); `409 stallNotOperating` (E07-T19) |
| J5 | Checkout | **Web (E02-T06, ADR-006):** "Đặt hàng" on `/cart` opens `/checkout` for the current stall's cart: a summary ("Món của <stall>", item count, total, "Sửa giỏ hàng"), then "Cách nhận món" (the stall's modes: "Giao tận nơi", or "Tự đến lấy" described with the location label; one mode is preselected), "Địa chỉ trong khu" ("Block hoặc toà nhà", "Số căn hộ", required for delivery), "Ghi chú cho gian hàng (không bắt buộc)" (500 characters at most), and "Thanh toán" (the cart's `paymentMethods` in their order: "Tiền mặt khi nhận hàng", "Chuyển khoản VietQR"; none preselected; with none, "Gian hàng chưa nhận thanh toán lúc này. Vui lòng quay lại sau." and "Đặt hàng" disabled, ADR-011). Errors show under their field (Vietnamese copy, the first invalid field focused). `403 signInRequired` → `/sign-in?returnTo=/checkout?payment=…` with "Đăng nhập để đặt món…" → back on the filled form; the buyer confirms again. Then `/orders/{orderId}/payment` (E02-T07; a confirmation until then). **Mini App (E02-T09):** the same `/checkout` and shared form from "Đặt hàng" on `/cart`; `403 signInRequired` opens the Mini App's own `/sign-in?returnTo=/checkout?payment=…` and comes back to the filled form, without leaving the app. No buyer phone (user decision 2026-11-24). | `PUT /carts/{id}/fulfillment` (R12, provisional), `GET /carts/{id}` (`paymentMethods`, built, backend E07-T21), `POST /carts/{id}/checkout {providerId}` (`409` for a provider outside `paymentMethods`, E07-T21), `POST …/checkout/reset`, `POST …/checkout/complete {sessionId}` (built, backend E07-T20; ADR-003 D5); `signInRequired`, `stallNotOperating` (E07-T19, provisional) |
| J6 | Pay | **Web (E02-T07, ADR-007):** `/orders/{orderId}/payment` ("Thanh toán đơn hàng", "Đơn hàng #<displayId>") reads the order first. **VietQR awaiting payment:** the code drawn from the backend's payload, unchanged (`uqr`, dark on light in every theme, "Mã VietQR chuyển khoản <amount>"), "Lưu ảnh mã QR" (PNG `vietqr-<displayId>.png`), the amount, the bank and account holder, the account number and "Nội dung chuyển khoản" with "Sao chép" (a polite "Đã sao chép", or a selected read-only field to copy by hand), and "Gian hàng sẽ xác nhận khi nhận được tiền. Bạn không cần bấm gì thêm." **Approved (ADR-009, 2026-11-25):** "Số tiền" with "Sao chép" (shows "45.000 ₫", copies `45000`) and a 300 px code, or the full column when narrower (E02-T07). Later, "Mở <bank>" buttons from the backend's `bankApps`, with an in-app browser hint (E02-T19, R16). **Cash:** "Thanh toán <total> bằng tiền mặt khi nhận món", worded for delivery or pickup; no instructions call. **Other states:** "Gian hàng đã xác nhận nhận tiền", "Đơn hàng đã huỷ", "Đang xử lý" or "Chưa có thông tin chuyển khoản" with "Kiểm tra lại", and no code. **Signed out** (for example after a reload), or `401`/`403`: "Đăng nhập để xem đơn hàng" with a link back to the order. `404`: "Không tìm thấy đơn hàng". No "I have paid" button. **Mini App (E02-T09):** the same `/orders/{orderId}/payment`, with "Xem chi tiết đơn hàng" since E02-T29; "Lưu ảnh mã QR" saves the PNG to the gallery through ZMP `saveImageToGallery` (ADR-007 D4). | `GET /me/orders/{orderId}` (built, backend E08-T06-B); `GET /orders/{orderId}/payment-instructions` (backend E08-T15, E07-T18; fields requested in R13, provisional mock) |
| J7 | My orders | **Web (E02-T10):** `/orders` ("Đơn hàng của tôi", also in the signed-in account menu): newest first, 20 per page with "Xem thêm"; each row "Đơn hàng #<displayId>", the stall name (left out when the lookup fails), the market time `HH:mm dd/MM/yyyy`, the status (§7) and the total, opening the order. `/orders/{orderId}` ("Đơn hàng #<displayId>", back link "Đơn hàng của tôi"): status and "Đặt lúc …", "Gian hàng" (name and location label; left out on a `404` or failure), "Món đã đặt" (title, variant, quantity × unit price, line total) and "Tổng cộng", "Nhận hàng" ("Giao tận nơi: <block>, <unit>" or "Tự đến lấy tại <location>"), "Xem thông tin chuyển khoản" for a VietQR order awaiting payment, and, while the order is open, "Cần huỷ hoặc thay đổi đơn hàng? Vui lòng liên hệ trực tiếp gian hàng." No cancel button. The payment screen links back with "Xem chi tiết đơn hàng". Signed out, `401` or `403`: "Đăng nhập để xem đơn hàng" with the way back; `404`: "Không tìm thấy đơn hàng"; empty: "Bạn chưa có đơn hàng nào" with "Về trang chủ". **Mini App (E02-T29):** the same `/orders` and `/orders/{orderId}` with the shared code, opened from "Đơn hàng của tôi" in the account bar's menu (ADR-012 D1); the order queries are dropped when the session changes (`useOrderCacheReset` in the shell); the development warning for an unknown status is the app's own copy of the web hook. | `GET /me/orders[/{orderId}]` (built, E08-T06-B; keys asked in R19), `GET /local-market/stalls?storeId=` (built, E19-T04) (backend ADR-048 D5, D6, D9) |
| J8 | Sign in | **Web (E02-T05, ADR-004):** "Đăng nhập" in the header (icon only below 480 px) opens `/sign-in?returnTo=<path>`; "Tiếp tục với Google" redirects to the backend's OIDC issuer; `/auth/callback` completes it and returns to the path. Signed in, the header shows "Tài khoản" with "Đăng xuất". **Handled outcomes (user decision 2026-11-23, ADR-004 D3):** `AUTHENTICATED` only. Explained instead: `DEVICE_VERIFICATION_PENDING` ("Tài khoản này cần xác minh thêm"), `MFA_PENDING` ("… dùng xác thực hai lớp"), a refused account (`401`/`403`, "Không thể đăng nhập bằng tài khoản này"), a cancelled or failed redirect ("Đăng nhập chưa hoàn tất"); a failed `POST /me/customer` keeps the session and offers a retry. A `401` for the session shows "Phiên đăng nhập đã hết hạn."; a reload signs out. Without an issuer configured, `/sign-in` explains that sign-in is not available. **Mini App (E02-T09, ADR-012):** "Đăng nhập" in the account bar, and on `403 signInRequired`, opens `/sign-in?returnTo=<path>`: "Tiếp tục với Zalo" sends Zalo's access token with the kept device token, or, when the device has none, with the phone token from Zalo's consent (declining continues without it). Then the customer profile, and back to the path. Outcomes: the identity-link offer "Liên kết với tài khoản MND Market của bạn" (`accountLinkAvailable`, signed in with Zalo; ADR-014, E02-T36: "Gửi mã xác nhận" asks Zalo for a fresh phone token and sends `POST /auth/identity-link`; the six-digit code goes to the existing account's phone, shown masked; `POST /auth/identity-link/completion`; then the old session is dropped, the device token forgotten, and the buyer signs in again with a new consent; "Để sau", a declined consent and every refusal keep the Zalo-only session; resend after 60 s; three wrong codes or 5 minutes ask for a new code), "Chưa xác nhận được số điện thoại" (retry, or continue without it), "Zalo chưa phản hồi", "Cần xác nhận số điện thoại", "Chưa thể đăng nhập ở đây" (outside Zalo), and the web's wording for a second factor or a refused account. The session renews silently; a renewal that would need the phone shows "Phiên đăng nhập đã hết hạn." with "Đăng nhập lại". | backend OIDC `POST /auth/login` (self-registration, backend E02-T24); `POST /auth/zalo-mini-app` (E02-T25); `POST /me/customer` (E06-T13) (backend ADR-049; ADR-003 D4; ADR-004) |
| J9 | Reviews and seller rating | **Both apps (Epic 03, ADR-015, user decision 2026-12-02):** the stall page shows the store's rating (`GET /stores/{storeId}/rating-summary`, "Chưa có đánh giá" when none); a completed order's detail (`/orders/:orderId`) has "Đánh giá quán" (overall 1–5, optional delivery speed and packaging; edit, withdraw) and per-line "Viết đánh giá" (needs R25); a product card opens "Xem đánh giá" (sort, "Xem thêm", store reply, "Hữu ích", "Báo cáo"); listing cards show `★` only if the listing carries `stall.rating` (R26 parked by the backend; ADR-018 D3). Writes need sign-in. |
| J10 | Post-delivery surveys | **Both apps (Epic 04, ADR-016):** `/surveys` lists pending invitations and the answered history; `/surveys/:surveyId?invitation=<id>` is the paged form (required questions, `showIf` conditions, collection notice, optional profile); "Bỏ qua" dismisses an invitation; after sending, the one-time receipt code is shown and never stored; `/surveys/:surveyId/results` shows the results shared with respondents. |
| J11 | Booking | **Both apps (Epic 05, ADR-017):** a bookable variant shows "Chọn giờ" and opens the slot picker (availability with the cluster's `channelId` and `regionId`); confirming adds a booking line to the cart (the add-line call holds the slot); a cart with a booking line is prepaid only; `/bookings` ("Lịch đặt của tôi") lists the buyer's bookings. Needs R30 for discovery. |

Every screen has loading, empty, error, and offline states. A stall that stops operating while a cart is open is reported from the backend's cart refusal, not predicted by the client.

## 5. State Ownership (ADR-001 D5)

### 5.1 Client state (Zustand, `shared-logic`)

| Store | Holds | Persisted |
|---|---|---|
| `useClusterStore` | Selected cluster ID, name, `salesChannelId`, `regionId`; no key. The storefront key is app configuration, `VITE_STOREFRONT_PUBLISHABLE_KEY` (ADR-003 D2; E01-T04's per-cluster key is replaced). | Yes, browser or Mini App storage, wrapped so a failed read falls back to the picker |
| `useCartStore` | Map of stall ID → `{ cartId, guestToken }` (the token only for a guest cart, ADR-005 D2); the current stall | Yes, version 2 (`mnd-market.cart`); version 1 is dropped |
| `useSessionStore` | Signed-in state (`anonymous`, `signed-in`, `expired`), the in-memory bearer (the backend `sessionToken`, or the OIDC ID token for a buyer without a verified phone), and `customerId` from `POST /me/customer` (ADR-004 D4, D6) | No |

Prices, lines, and totals are never kept in a client store. They come from the cart query.

### 5.2 Server state (TanStack Query)

Keys come from one factory per domain (`cluster`, `listing`, `stall`, `cart`, `order`). After a cart mutation, invalidate that cart's detail key. Retries happen only on network and 5xx failures.

### 5.3 Time slots (ADR-001 D11, default 3)

| Code | Local time | Heading use |
|---|---|---|
| `MORNING` | 05:00–10:00 | Breakfast and coffee |
| `LUNCH` | 10:00–14:00 | Lunch |
| `AFTERNOON_EVENING` | 14:00–20:00 | Snacks and dinner |
| `NIGHT` | 20:00–05:00 | Late-night food |

The slot picks only the heading and the default category chip. Listing requests send `at=HH:mm` in `Asia/Ho_Chi_Minh`, computed from the device clock converted to that zone.

**Default chip per slot (user decision 2026-11-23, E02-T02; provisional):** `SLOT_CATEGORY_HANDLES` in `shared-logic/src/listings/slot-categories.js` lists category handles in priority order.

| Slot | Handles, in order |
|---|---|
| `MORNING` | `an-sang`, `ca-phe`, `banh-mi`, `xoi` |
| `LUNCH` | `com`, `bun-pho`, `mi`, `com-van-phong` |
| `AFTERNOON_EVENING` | `an-vat`, `tra-sua`, `com`, `lau` |
| `NIGHT` | `an-dem`, `chao`, `mi`, `an-vat` |

The first handle that `GET /categories` returns for the cluster's channel becomes the default chip; if none matches, or the categories fail to load, the default is "Tất cả". Handles are catalog data, derived from Vietnamese names, so they are not subject to the English naming rule in §4. Adjust the table once the platform defines the market's categories.

### 5.4 Using `@mnd-market/shared-logic` (E01-T04)

- Call `await initSharedLogic({ storage })` once before rendering. `storage` is any `getItem`/`setItem`/`removeItem` backend (the Mini App passes its own); the default is the browser's `localStorage`. Persisted stores use `skipHydration`, so nothing is loaded before this call. Storage failures never throw; the app keeps working in memory.
- Persisted keys: `mnd-market.cluster`, version 2 (E02-T13), which holds `{ id, name, salesChannelId, regionId }`, and `mnd-market.cart`, version 1. Another version or malformed data is dropped, not migrated. The version 1 cluster with its per-cluster key is dropped and overwritten, so the buyer picks the cluster again (ADR-003 D2). `selectCluster()` refuses a cluster without all four fields.
- **Sign-in (E02-T05, ADR-004).**
  - `completeSignIn(apiClient, { idToken })` posts `/auth/login`, starts the session only for `AUTHENTICATED`, then calls `loadCustomer(apiClient)` (`POST /me/customer`). It returns `{ ok: true }` or `{ ok: false, problem }`, where `problem` is a `SignInProblem` (`unavailable`, `verification-required`, `mfa-required`, `account-refused`, `customer-failed`, `failed` with `error`). No device token or challenge is kept (web).
  - **Zalo (E02-T09, ADR-012):** `signInWithZalo(apiClient, zalo, { phone, renew })` posts `/auth/zalo-mini-app` (built, backend E02-T25 and ADR-068; R20 answered; E02-T32): `{accessToken, deviceToken}` when `mnd-market.zalo-device` holds one, else `{accessToken, phoneToken?}`; a `DEVICE_VERIFICATION_PENDING` for a kept token forgets it and asks for the phone; a renewal never asks (`renewal-needs-phone`). `AUTHENTICATED` always carries a `sessionToken` and `sessionExpiresAt` (backend ADR-068 D1; one without is a failure), keeps a returned `deviceToken`, starts the session, then `loadCustomer`; a live session is renewed in place (`useSessionStore.renew`, the customer ID kept). Further `SignInProblem`s: `zalo-unavailable` (`503`), `phone-invalid` (a `400` after a phone token was sent; the built route sends `400 VALIDATION_ERROR` with the message `invalidPhoneToken`, our R23), `renewal-needs-phone`. `renewZaloSession` ends the session only for a renewal that needs the phone or is refused; `useZaloSessionRenewal(zalo)` renews 13 minutes after each sign-in (`ZALO_RENEW_AFTER_MS`) and once on expiry, returning `{ renewing }`. `forgetZaloDevice()` on sign-out. `mocks/auth.mock.js` serves the route as built (stand-in tokens `zat_<user>`, `pht_<9 digits>`, `MOCK_TAKEN_PHONE_TOKEN`) and the built `POST /me/customer`.
  - `signInPath(returnTo)` builds `/sign-in?returnTo=`; `safeReturnPath()` keeps only same-origin paths that are not sign-in routes. Checkout (E02-T06) navigates to `signInPath('/checkout…')` on `403 signInRequired`.
  - Other code reads `useSessionStore` `status` and `customerId`; E02-T04 claims the guest carts when `customerId` appears (ADR-004 D7).
  - `resolveSignInConfig({ issuer: import.meta.env.VITE_OIDC_ISSUER, clientId: import.meta.env.VITE_OIDC_CLIENT_ID })`: `https` issuer (or `http://localhost`) and a client ID, else `{ available: false }`.
  - `buyer-web` only: `src/platform/oidc.js` is the one importer of `oidc-client-ts`, loaded on demand in its own chunk; `takeCallbackUrl()` in `main.jsx` takes `code` and `state` out of the address bar before rendering.
- **Configuration (E02-T13, ADR-003 D2, D3).** Each app calls `resolveStorefrontConfig({ publishableKey: import.meta.env.VITE_STOREFRONT_PUBLISHABLE_KEY, baseUrl: import.meta.env.VITE_API_BASE_URL })` before anything else. It reads each value by name, so no other `VITE_*` value reaches the bundle.
  - The result is `{ ok: true, publishableKey, baseUrl }`, where `baseUrl` defaults to `/api`.
  - Otherwise it is `{ ok: false, problem }`, where `problem` is a `ConfigProblem` (`missing-key`, `invalid-key`). The app then renders only `ConfigurationError` from `@mnd-market/ui`: no picker and no request.
  - A key is valid when it is `pk_` followed by at least one non-space character (`isPublishableKey`).
- Create the app's API client with `createStorefrontApiClient({ baseUrl, publishableKey, fetchImpl })`. It sends the configured key as `X-API-Key` on every request, alone or with the in-memory session token. It wires `getAccessToken` and `onUnauthorized` (expire the session for that token). It throws a `TypeError` for a key that is not `pk_`, without the value in the message. Render `<StorefrontProvider apiClient queryClient>` once around the router; it provides TanStack Query and the API client, which code reads with `useApiClient()`. Apps import neither `@tanstack/react-query` nor `@mnd-market/api-client` directly; `ErrorKind` and `ApiRequestError` are re-exported for error screens (E01-T05).
- `useCartStore`: `setCart(stallId, cartId, guestToken = null)`, `markClaimed(stallId, cartId)`, `startNewCart(stallId)` (the D6 "Start a new cart", which forgets the old entry and its token), `forgetCart(stallId)`, `entryFor(stallId)`, `cartIdFor(stallId)`. Decide whether to show the D6 dialog with `needsStallSwitchConfirmation({ currentStallId, targetStallId, currentLineCount })`, using the line count from the backend cart.
- `createQueryClient()` for the app's single query client; pass `{ queries: { retryDelay: 0 } }` only in tests. Mutations never retry, even if an override asks.
- `createQueryKeys(domain)` per domain; export each domain's keys so other code can invalidate them.
- **Clusters (E02-T01):**
  - `useClusters({ coords })` lists clusters. Without coordinates it sorts them by name in Vietnamese order. With them it keeps the backend's order: covering clusters, nearest first.
  - `toLocationQuery(coords)` rounds coordinates to 4 decimals.
  - Each item is `{ id, name, salesChannelId, regionId, area, distanceM }`. Pass it to `useClusterStore.getState().selectCluster()`, which keeps the four stored fields.
  - `toClusterSummary()` is the only reader of the provisional response fields (backend table columns in camelCase).
  - `useSelectedClusterCheck()`, called once in each app shell, re-reads the selection:
    - a `404` clears it and sets `removedCluster: { name }`, held in memory only, which the picker shows as a notice;
    - a changed name, channel or region is stored;
    - other failures keep the selection.
  - `clusterKeys` holds the cluster query keys. `formatDistance(m)` shows `350 m` or `1,2 km`.
- **Discovery (E02-T02):**
  - `useHomeDiscovery({ cluster, searchParams, setSearchParams })` holds the whole home state for both apps. The app passes its router's search params in, because `shared-logic` never imports the router. The hook returns props for `TimeSlotHeading`, `SearchBox`, `CategoryChips`, `FulfillmentFilter` and `ListingResults` from `@mnd-market/ui`. `readDiscoveryParams()` and `writeDiscoveryParams()` read and write the URL.
  - When no category is chosen, listings wait for the categories, so the default chip never costs a second request.
  - `useListings({ clusterId, filters })` is an infinite query, 20 items per page. `at` is taken when the first page is requested (each refetch included), and the next pages reuse it.
  - `useCategories(channelId)` asks for `page=0&limit=100` and is cached for 5 minutes.
  - `toListingCard()` is the only reader of the listing fields built by backend E19-T04 and ADR-057 (`productId`, `title`, `thumbnail`, `price {amount, currencyCode}`, `stall {id, name, operatingNow, operatingAt}`, `fulfillmentModes`). A price shows only if it is a whole VND amount, and an image only if it is `https`.
  - `toListingFilters()` cuts `q` to `SEARCH_MAX_LENGTH` (100, the backend limit; the search box has the same `maxLength`), so a long URL never gets a `400` (E02-T22).
  - `Fulfillment` (`ALL`, `SELF_DELIVERY`, `PICKUP`) holds the backend values. Paging follows the backend `meta` `{ total, page, limit }`, with a zero-based page.
- **Stalls (E02-T03):**
  - `useStallDetail({ stallId, fallbackClusterId })` holds the whole stall screen for both apps. It returns `stall` (`data`, `isLoading`, `notFound`, `error`, `onRetry`, and since E02-T16 `clusterName`) for `StallHeader`, and `products` for `ListingResults` with `inStall`. The products wait for the profile, and use its `clusterId`, or else the selected cluster. `clusterName` is the selected cluster's name when the stall is in it, with no request. Otherwise it comes from `useCluster(clusterId)` (`GET /local-market/clusters/{id}`, cached under `clusterKeys.detail(id)` like the selected-cluster check). It is null until known. `StallHeader({ clusterName })` then labels `SELF_DELIVERY` "Giao trong <name>" (`map-marker-radius`), and "Giao tận nơi" while it is null (ADR-008 D1).
  - `toStallProfile()` is the only reader of the profile fields built by backend E19-T04 (`id`, `storeId`, `clusterId`, `name`, `locationLabel`, `fulfillmentModes`, `todayHours {opening, closing}`, `operatingNow`; aligned in E02-T22, before which it read guessed column names) and E19-T14 (`dineIn`, `deliveryNote`), plus the provisional `photos` (E19-T16). It keeps only those fields, so `contact` and anything else never reach the query cache (§8, §12). E02-T11 adds the contact reader.
  - `useListings({ clusterId, stallId })` sends `stallId` (R8, backend ADR-051, built). `stallPath(stallId)` builds the client route; apps pass `renderStallName` to `ListingResults` so the card's stall name is their router link (`@mnd-market/ui` imports no router).
  - Ordering on the stall page starts in E02-T04, which disables it from `stall.operatingNow`; the header's notice already gives the reason and the hours.
- **Carts (E02-T04, ADR-005).**
  - `useCart(stallId?)` reads the stall's cart (the current stall by default) with `GET /carts/{id}`, sending `X-Cart-Token` for a guest cart. A cart the backend refuses (`401`/`403`/`404`) or reports completed is forgotten. `toCart()` is the only reader of the cart read shape (Cart SAD §14, backend ADR-056, our R10; built by backend E07-T21 on 2026-11-24, aligned in E02-T23, which checks it against the SAD's example): `{ id, storeId, customerId, completed, items[{ id, productId, variantId, title, variantTitle, imageUrl, quantity, unitPrice }], lineCount, totals{ subtotal, total, complete, incompleteReasons }, paymentMethods, fulfillment }`, whole VND only. A quantity or amount may arrive as a number or a whole decimal string (`"2.00"`); anything else drops the line or the amount. The line `subtotal` is not read: the cart shows unit prices and the backend's totals. `title` is the backend's `productTitle` (the backend's `title` is the variant's when it has one). The cart screen's "total will be updated" note ignores `fulfillment_missing`, which is completed at checkout (backend ADR-058 D4).
  - `useAddToCart({ confirmSwitch })` returns `add({ stall, cluster, variantId })`. It asks `confirmSwitch({ currentStallName, targetStallName })` when the current stall's cart has lines, then `openCart` (guest cart, or the customer's current or new cart, in the cluster's `salesChannelId` and `regionId` and the stall's `storeId`) and adds the line. A lost cart is replaced once; `stallNotOperating` is passed on.
  - `useCartLineActions(entry)`: `setQuantity` (0 removes) and `remove`. After every change the cart is read again; a read already in flight is cancelled first, because it may predate the change (`refreshCart`).
  - `useGuestCartClaim()`, called once in each app shell, claims every guest cart when the session's `customerId` appears (ADR-005 D5): claimed carts keep the returned ID without a token, refused ones are forgotten, failed ones are kept for the next try.
  - `@mnd-market/ui`: `AddToCart`, `CartView`, `cartErrorCopy` (by code, then kind), and `stallSwitchConfirmOptions` for `useConfirm`. `ListingResults` takes `renderAction(listing)`.
  - Listing items carry `variants [{ id, title, price }]` (backend ADR-057, our R11; approved, not built), read by `toListingCard()`.
- **Checkout (E02-T06, ADR-006).**
  - `placeOrder(apiClient, { stallId, entry, details, providerId })`: `PUT …/fulfillment` (backend ADR-058), then `POST …/checkout`. A `409` with no code of its own (the built backend's `DOMAIN_CONFLICT`) is either incomplete totals or an earlier attempt with another method or total. The client reads the cart to tell them apart. Incomplete totals give `details-required` for `fulfillment_missing` and `cart-changed` otherwise. Complete totals mean a changed attempt: `…/checkout/reset` once, then prepare again. If the totals are complete but the chosen provider is no longer in the cart's `paymentMethods` (the built refusal, Cart SAD §14), the result is `invalid` on `providerId` with no reset (ADR-011 D2). `409 fulfillmentModeUnavailable` is an `invalid` result on `mode`. Then `POST …/checkout/complete` with the snapshot's `paymentSession.id`, retried with the same session after a network failure (the backend replays the same order). On success the stall's cart entry is forgotten. Returns `{ ok: true, orderId }` or `{ ok: false, problem, fieldErrors?, error? }` (`CheckoutProblem`: `sign-in-required`, `stall-not-operating`, `cart-changed`, `details-required`, `invalid`, `failed`).
  - `useCheckout({ stallId, entry })`: `submit`, one run at a time, with `pending` and `outcome`.
  - `toCheckoutDetails(values, { modes, paymentMethods })` builds the backend ADR-058 body and the client checks (block and unit at most 64 characters, the note at most 500); `offeredPaymentMethods(cart)` is exactly the cart's `paymentMethods`, `[]` when it lists none (ADR-011 D1; before E02-T23 it fell back to `cod`, `vietqr_direct`). Backend field errors get Vietnamese copy for the known fields.
  - `toCart()` also reads `fulfillment { mode, address { block, unit } | null, note }` (backend ADR-058 D5, provisional; `null` from the built read until E07-T22) and `paymentMethods` (ADR-056 D4, built; the stall narrowing of ADR-058 D6 is not).
  - `@mnd-market/ui` `CheckoutForm` (radio choices named by their label and described by their hint; with no method, the ADR-011 message and a disabled submit).
- **Orders and payment (E02-T07, ADR-007).**
  - `useOrder(orderId)` reads `GET /me/orders/{orderId}` once the session is signed in. `toOrder()` keeps `{ id, displayId, storeId, total, providerId, paymentState, buyerStatus, fulfillmentMode, lines, deliveryAddress, createdAt, canceledAt }` only (E02-T10): lines `{ title, variantTitle, quantity, unitPrice, subtotal }` with whole-VND amounts, the address as `{ block, unit }` from `address1` and `address2` (backend ADR-058 D3; `null` for pickup), and ISO instants. The address's name and phone, a line's thumbnail and IDs, `metadata`, and any other field are never read.
  - **Order list (E02-T10):** `useOrders()` is an infinite query under `orderKeys.list({})` (no personal data in the key), `GET /me/orders?page=&limit=20`, pages from 0, more while `(page + 1) * limit < meta.total`; `toOrderSummary()` keeps `{ id, displayId, storeId, total, buyerStatus, itemCount, createdAt }`. The `status` filter is not used (it scans only the newest 500 orders). `useOrderList()` adds each row's stall name from one `GET /local-market/stalls?storeId=` per store (`stallByStoreKey`, five minutes fresh) and drops an order repeated on a later page; `useOrderDetail(orderId)` composes the order and its stall, whose `404` or failure leaves the stall out.
  - **Session change (E02-T10):** `useOrderCacheReset()`, mounted in the app shell, removes every `order` query (lists, details with the address, payment instructions) when the session's token changes or ends, so a buyer signing in on the same tab never sees an earlier buyer's orders.
  - `@mnd-market/ui` (E02-T10): `OrderStatus`, `OrderList` (the app renders each row's link), `OrderDetail`. `formatMarketDateTime()` shows an instant as `HH:mm dd/MM/yyyy` in Asia/Ho_Chi_Minh.
  - `usePaymentInstructions(orderId, { enabled })` is cached under `[...orderKeys.detail(id), 'payment-instructions']`. It is enabled only when `needsPaymentInstructions(order)`: a `vietqr_direct` order in `pending_collection` and not cancelled.
  - `toPaymentInstructions()` (backend ADR-060, provisional) keeps `qrPayload` byte for byte. When the state is known and is not `pending_collection`, the backend withholds the payload, payee and reference (D7). The result then carries only the state, so the screen shows confirmed or cancelled. It returns null for a missing or padded payload, an amount that is not whole VND, or a blank reference.
  - `paymentViewFor(order, instructions)` gives `PaymentView`: `vietqr`, `cash`, `captured`, `canceled`, `processing`, or `unavailable`. The instructions' state wins over the order's.
  - `@mnd-market/ui`: `QrCode` (one SVG path, 4-module quiet zone, level M), `qrModules`, `qrPngBlob`, `CopyValue` (a `writeText` prop for the Mini App's clipboard), `VietQrPayment`, `CashPayment`, `PaymentStatus`. `uqr` 0.1.3 is bundled only in the lazy payment route.
  - Tests decode the drawn code with `jsqr` 1.4.0 (a dev dependency): from the SVG in unit tests, and from the screen and the saved PNG in the browser.
- **Mocks (E02-T01):**
  - Since E02-T07, `orders.mock.js` holds one order book per mock instance; the cart mock's completion records each order there, with its lines and address, and two settled orders are seeded: `order_mock_paid` (captured) and `order_mock_canceled`. Since E02-T10 it also seeds 22 past orders (`order_mock_past_<n>`, every status, so the list has a second page; those of `st_mock_closed`, a store that is not a stall, get a `404` stall lookup) and serves `GET /me/orders` (newest first, `limit` 1–50, `status` validated). `GET /me/orders[/:orderId]` follow the built routes (a session only; `403` with only the key); the detail's address carries a fictional name and phone the client must never read. `stalls.mock.js` serves `GET /local-market/stalls?storeId=`. The provisional R13 instructions carry a valid EMVCo string (`vietQrPayload`, `crc16`) for a fictional payee, `MOCK_PAYEE` (BIN 970000, assigned to no bank), and return `404` for `cod`.
  - `@mnd-market/shared-logic/mocks` exports `createStorefrontMockFetch({ baseUrl, clusters })`, plus `MOCK_CLUSTERS` and `clusterRoutes`. It is built on `@mnd-market/api-client/mock-fetch`, and route modules are `src/mocks/*.mock.js`.
  - Route modules: `clusters.mock.js` (E02-T01); `listings.mock.js` (E02-T02), which covers listings with the phase 1 accent-folded search, **only the stalls operating at `at` in the cluster-wide list and a stall's whole menu with `stallId` (backend ADR-051 D2, D3, aligned 2026-11-24)**, stalls operating now first and at most 50 per page, five Ehome 3 stalls (one, Chè Cô Tư 15:00–22:00, so 22 dishes are open at 17:00 for paging), plus `/categories` by channel, and (E02-T03) the R8 `stallId` filter, which returns a stall's products whether or not it is operating; `stalls.mock.js` (E02-T03), the stall profile, with `contact` for the one opted-in mock stall; `carts.mock.js` (E02-T04), the built cart routes with in-memory carts per mock instance, the built backend ADR-056 read (Cart SAD §14's keys, from `GET /carts/{id}`, `GET /carts/current` and the claim; a completed cart stays readable with `paymentMethods: []`; checkout refuses a provider outside `paymentMethods` with `409 DOMAIN_CONFLICT`, E02-T23), plus the provisional E07-T19 `409 stallNotOperating` by the mock clock. Since E02-T06 it also covers checkout preparation (one attempt per method and total, otherwise a `409 DOMAIN_CONFLICT`, as built), reset, and completion with replay. The provisional backend ADR-058 parts: `PUT …/fulfillment` with its field errors; totals incomplete with `fulfillment_missing` until the details are set, refused at checkout as `409 DOMAIN_CONFLICT`; `409 fulfillmentModeUnavailable`; and the claim, where the guest's details win. Also E07-T19's `403 signInRequired` for a guest cart. Listing items carry backend ADR-057 `variants` (two products have a choice), indexed by `MOCK_VARIANTS`.
  - `createStorefrontMockFetch({ now, paymentMethods })` takes the mock server's clock for a stall's "operating now", and the providers every open cart offers (default `cod`, `vietqr_direct`; E02-T23). Browser checks pass the page's fixed time to `serveMockApi(page, log, { now, paymentMethods })`, since the mock runs outside the page.
  - Apps load it only in `main.jsx`, behind `import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true'`, as a dynamic import, so production bundles never contain it.
  - Tests and the browser checks (`e2e/checks.js` `serveMockApi`) use the same module.
- `formatVnd(amount)` for every price (numbers, bigints, or whole-number strings). `getTimeSlot()` and `toMarketTime()` always use `Asia/Ho_Chi_Minh`.

## 6. Cart Rules (ADR-001 D6)

1. A cart belongs to one stall (backend ADR-047 D8). The client keeps one cart ID per stall.
2. Adding an item from the current stall adds a line to its cart.
3. Adding an item from another stall while the current cart has lines opens the **stall-switch dialog**:
   - Title: the cart already has items from *<current stall>*.
   - **Keep current cart** (initial focus): closes the dialog; nothing changes.
   - **Start a new cart**: forgets the old cart ID, creates or reuses a cart for the new stall, and adds the item.
   - Closing the dialog any other way is the same as Keep.
4. Quantities and prices shown are the backend's after each mutation. The client sends variant IDs and quantities only.
5. **Variants (ADR-005 D4):** a product with one orderable variant is added directly; with several, the buyer picks one first; without one, no add button.
6. **Claim at sign-in (ADR-004 D7, ADR-005 D5):** guest carts are claimed when the customer is known, and then belong to the customer (merged into the customer's cart for the same store, or converted).
7. **Refusals by `reason` (backend ADR-069, E07-T24, our R21; E02-T31):** the built cart and checkout carry an additive `reason` on the error entry. Refusals are matched with `hasReason(name)`; the client never parses a message and reads no stall profile to explain a refusal:
   - a line add or a quantity increase refused with `409` `stallNotOperating` → "Gian hàng chưa mở bán";
   - at checkout, `403` `signInRequired` → sign in; a `403` without it is a plain failure;
   - `409` `stallNotOperating` → stall not operating; `fulfillmentModeUnavailable` or `fulfillmentNotSupported` → the mode field; `providerNotOffered` → the payment field; `incompleteTotals` → read `GET /carts/{id}` for `totals.incompleteReasons` (D5: the statement carries no list); `totalChanged`, `providerChanged`, `attemptEnded` → reset once and prepare again; `noPayableBalance`, `alreadyPaid`, `alreadyCompleted`, `cartCompleted` and a `409` without a reason (an older backend build) → "the cart changed".

## 7. Orders and Payment (ADR-001 D8, D10)

- Payment methods are what the backend offers the stall's cart: `cod` and `vietqr_direct` (the cart's `paymentMethods`, backend ADR-056 D4, built; ADR-058 D6, not built: `cod`, then `vietqr_direct` when the store has a live payee account). The client offers exactly that list, with no fallback (ADR-011, superseding ADR-006 D3 in part).
- The VietQR screen shows the backend's QR, amount, and transfer reference exactly as received, with a copy action for the reference. It says that the stall confirms receipt. There is no "I have paid" button that changes state. The client draws the code from the backend's EMVCo payload without changing it (ADR-007 D2). It also shows the payee's bank, holder, and account number for a manual transfer, and offers the code as a PNG (D3, D4). A cash order gets cash instructions (D5). Banking-app links, if any, come only from the backend; the client composes no payment link and sends payee data to no other host (ADR-009 D1).
- Buyer status wording is one table in `shared-logic`, keyed by the backend's seven `buyerStatus` values: `awaiting_payment_confirmation`, `preparing`, `ready_for_pickup`, `out_for_delivery`, `completed`, `canceled` and `on_hold` (backend ADR-048 D6; ADR-003 D5). An unknown value displays as a neutral "Đang xử lý" and is logged as a warning in development. **Wording (user decision 2026-11-27, E02-T10):** "Chờ gian hàng xác nhận thanh toán", "Đang chuẩn bị", "Sẵn sàng để nhận", "Đang giao", "Đã hoàn thành", "Đã huỷ", "Đang chờ xử lý" (`BuyerStatus`, `buyerStatusLabel()`); the development warning (`useUnknownStatusWarning` in buyer-web, once per value) names only the value.
- An order is created by the cart completion route after authorization (backend E07-T20). Payment instructions load by that order ID. There is no buyer cancellation (backend ADR-048 D8).

## 8. Buyer–Seller Contact (ADR-001 D9)

- The merchant's phone number is never displayed, stored, or logged by the client.
- **Contact via Zalo** appears on the stall screen and the order detail only when the backend returns `contact: {channel: "zalo", zaloUserId, url: null}` (backend ADR-048 D10; ADR-003 D6).
  - **Inside the Mini App:** a "Liên hệ qua Zalo" button calls `openChat({type: "user", id: zaloUserId, message})`. The pre-filled message holds only the order display ID, when there is one.
  - **On the web:** a hint and no button: "Liên hệ gian hàng qua Zalo trong ứng dụng MND Market trên Zalo".
- `zaloUserId` is personal data: never logged, and never stored outside the query cache.
- Without a handle, the screens show only the public location label (block and unit).
- **Built (E02-T11, 2026-12-01, against the contract of backend E19-T11, built 2026-12-01 and checked by E02-T33; the stall mock stands in until mnd-dev is rebuilt):**
  - `toStallProfile()` keeps `contact` as `{ channel: 'zalo', zaloUserId }` only for the `zalo` channel and an ID of 1–64 letters, digits, `_` or `-`; otherwise `null`. `url` is never read. The profile, with the contact, is cached by stall ID and by store; `useOrderDetail()` passes `stall.contact` on.
  - `@mnd-market/ui`: `StallHeader` and `OrderDetail` take a `contact` slot, which sits under the location label. `ZaloContactButton({ onOpen })` is the Mini App's "Liên hệ qua Zalo"; it is disabled while opening, and a failure shows "Không mở được Zalo. Vui lòng thử lại." (`role="alert"`) without logging. `ZaloContactHint` is the web's text with no control. Neither receives the ID.
  - The Mini App calls `zalo.openChat(zaloUserId, message)` (`platform/zalo.js` → `zmp-sdk/apis` `openChat({ type: 'user', id, message? })`). `zaloContactMessage(displayId)` is "Đơn hàng #<displayId>" on the order detail, and the stall screen sends no message (user decision 2026-12-01).
  - The e2e stand-in for `zmp-sdk/apis` records the chats in `window.__zaloStandIn.chats`, and `chatFails: true` makes it reject.

## 9. Backend Contracts

| Contract | Backend source | Status (2026-12-01) |
|---|---|---|
| Cluster, listing, and stall reads, plus the storefront key rule and the stall lookup by `storeId` | [Local Market SAD §8](../backend-api/specs/02-14_SAD_Local_Market.md); E19-T02, E19-T04; backend ADR-048 D2, D9 | Built (E19-T02 2026-11-23, E19-T04 2026-11-26). Adapters and mocks aligned with the documented shapes (E02-T22, 2026-11-27): the profile's `name` and `locationLabel`, `q` at most 100 characters. Value formats and the `401` rule documented by [backend ADR-067](../backend-api/adr/067-storefront-response-formats.md) (our R18, 2026-11-27); `todayHours` is `"HH:mm:ss"`, read as `HH:mm`, and the stall mock sends `"HH:mm:ss"` (E02-T30) |
| Storefront categories `GET /categories?channelId=` | [Product SAD](../backend-api/specs/02-3_SAD_Product_Management.md) §3.3 | Built (used by E02-T02) |
| Guest and customer carts | `/carts` routes in `mnd-store-api` (cart module); stall rules E07-T19 (guest checkout refused, ADR-048 D7) | Routes and stall rules built (E07-T19 approved 2026-11-27); the refusals carry a `reason` (backend ADR-069, built by E07-T24, not yet on mnd-dev), read per §6 rule 7 (E02-T31) |
| Fulfillment mode, block and unit, note, and offered payment methods on the cart | [backend ADR-058](../backend-api/adr/058-stall-checkout-details-on-cart.md) (our R12); E07-T22, E03-T13, E08-T17 | Built (E07-T22 2026-11-27; E08-T17 2026-11-27: pickup orders, and the buyer's `note` on the order detail's `fulfillment`, which the storefront does not show); mock aligned (E02-T06, E02-T08) |
| Cart read with lines and totals | [backend ADR-056](../backend-api/adr/056-cart-read-lines-totals.md) (our R10); E07-T21 | Built and approved 2026-11-24 (Cart SAD §14), with checkout refusing a provider outside `paymentMethods` (`409`); client and mock aligned in E02-T23 |
| Orderable variants on listing items | [backend ADR-057](../backend-api/adr/057-listing-orderable-variants.md) (our R11); with E19-T04 | Built with E19-T04 (2026-11-26); adapter and mock match (E02-T22) |
| Checkout completion into an order | backend ADR-048 D11, E07-T20 | Built (E07-T20 approved 2026-11-23); used by E02-T06 behind a mock of the same flow |
| VietQR payment instructions | [backend ADR-060](../backend-api/adr/060-vietqr-payment-instructions-response.md) (our R13); E07-T18, E08-T15 | Approved 2026-11-25; E07-T18 built (approved 2026-11-27: the payee account, `vietqr_direct`, the snapshot at order creation), E08-T15 (the route) built (approved 2026-11-28); `toPaymentInstructions()` and the mock match the built `OrderPaymentInstructions` (compared in E02-T08, 2026-12-01) |
| Stall dine-in seating and delivery note on the profile | [backend ADR-062](../backend-api/adr/062-stall-dine-in-and-delivery-note.md) (our R14); E19-T14 | Built (E19-T14, 2026-11-27); adapter and mock match since E02-T17, checked in E02-T22 |
| Staff-approved stall photos on the profile | [backend ADR-063](../backend-api/adr/063-stall-serving-area-photos.md) (our R15); E19-T15, E19-T16; image access: our `MARKET-REQ-2026-11-26-stall-photo-image-access` (R17) | Built (E19-T15, E19-T16, approved 2026-11-27). The photo mock and `toPhotos()` from E02-T18 match the built profile and route (compared in E02-T30): `sizes` lists 800 and 1600, URLs are `<store.media.public-base-url>/local-market/stall-photos/{photoId}/{size}`, `https` except `http://localhost` and `http://127.0.0.1` (the backend's development default is `http://localhost:8081`); the route sends `image/jpeg`, `Cache-Control: public, max-age=86400`, and `404` with `no-store` for a photo that is not shown. Image access answered by [backend ADR-064](../backend-api/adr/064-public-stall-photo-renditions.md) (2026-11-26): `GET /local-market/stall-photos/{photoId}/{size}` is public (no key, a stale bearer ignored), `Cross-Origin-Resource-Policy: cross-origin`, one fixed `https` image origin per environment, the backend's `store.media.public-base-url` (E19-T16) |
| Banking-app links in the payment instructions | [backend ADR-061](../backend-api/adr/061-banking-app-links-deferred.md) (our R16) | Deferred by the backend (2026-11-25); no task |
| Buyer order detail `GET /me/orders/{orderId}` | backend ADR-048 D5, E08-T06-B | Built (E08-T06-B approved 2026-11-23); used by E02-T07 behind a mock of the same shape |
| Response envelope `{ data, meta, errors }` | `common/api/ApiResponse.java` | Built |
| Buyer self-registration (Google) | backend ADR-049 D1, E02-T24 | Approved and built (E02-T24 approved 2026-11-23) |
| Customer profile `POST /me/customer` | backend ADR-049 D5, E06-T13 | Built (E06-T13 approved 2026-11-23); used by E02-T05 |
| Login `POST /auth/login` (`AUTHENTICATED`, `DEVICE_VERIFICATION_PENDING`, `MFA_PENDING`) | IAM SAD §9, §13; backend `LoginResponse` | Built; used by E02-T05 (ADR-004 D3) |
| Zalo Mini App sign-in | backend ADR-049 D2, D3, E02-T25; identity link backend E02-T26 (built, not deployed to mnd-dev; the client is E02-T36, ADR-014; refusal `reason`s: backend ADR-071, E02-T38) | Built on the backend `sandbox/main` (E02-T25, ADR-068; flag `IAM_ZALO_MINI_APP_ENABLED`, not deployed to mnd-dev; the live Zalo check is host-only); the client follows it (E02-T32); the mock is `auth.mock.js` |
| Store and product rating summaries, seller rating, line reviews, public reviews, helpful vote, report | [Feedback SAD](../backend-api/specs/02-11_SAD_Feedback_Management.md) §5, §6, §11.6; built `ReviewController`, `SellerRatingController`, `ProductReviewController`, `ReviewReportController`, `HelpfulVoteController` (backend E16-T03, T04, T07, T09); used by Epic 03 (ADR-015). Answered by backend ADR-075 (ADR-018): `items[].id` and `GET /me/reviews?orderId=` (R25), refusal `reason`s (R27) | Built (backend E16-T24, E16-T26, E08-T20); the listing rating (R26) is parked by the backend. Client adapters, mock and screens match the built `PublicReviewResponse`, `HelpfulVoteResponse` and `ReviewReportRequest` keys (checked in E03-T07, 2026-12-02) |
| Survey invitations, answering, dismissal, answered history, shared results | Feedback SAD §11, §12; built `MySurveyController`, `SurveyController`, `SurveyReceiptController`, `SurveySharedResultsController` (backend E16-T08, T13, T14); used by Epic 04 (ADR-016). Built since (ADR-018 D4, D7 outcomes): R28 (own answers by account, E16-T27), R29 (refusal reasons and invalid-answer `field`, E16-T25) | Built (mnd-store-api `sandbox/main`); adapters, the `showIf` evaluator and `surveys.mock.js` match the built DTOs (E04-T01); the pending list, the answering form with the receipt screen and the order-page card, the answered history, the shared results and my answers (by account and by receipt code) are live in both apps (E04-T02..T04); reasons and the by-account routes are aligned with the built E16-T25 and E16-T27 (E04-T05); the mock stands in until the host check |
| Booking availability, my bookings, booking lines in the cart, prepaid-only checkout | [Booking SAD](../backend-api/specs/02-12_SAD_Booking_Management.md) §8, §14; built `BookingStorefrontController`, `AddCartLineItemRequest.slotId`, `CartBookingRules` (backend E17-T04, T10, E07-T15, T17; backend ADR-043, ADR-046, ADR-072); used by Epic 05 (ADR-017). Backend ADR-075 (ADR-018): R30 parked for a user decision (**bookable variant and resource on listings: unanswered**), R31 authorized, not built (E07-T25); R32 (reasons, E17-T12) and R33 (`title`, `storeId`, E17-T13) built | Built; E05-T01 adapters and the availability and my-bookings mock match the built DTOs; the variant and cart-line booking facts (R30, R31) are provisional adapters only |
| Buyer order list and detail | backend ADR-048 D5, D6, E08-T06-B | Built (E08-T06-B approved 2026-11-23); used by E02-T07 and E02-T10 behind a mock of the same shape. Keys documented by [backend ADR-066](../backend-api/adr/066-buyer-order-response-keys.md) (our R19, 2026-11-27; OMS SAD §14 "Response keys") and match the adapter. A line's name is `items[].productTitle` (added by E08-T18, built 2026-11-27), falling back to `title`, which is the variant title, with `variantTitle` as the option, as on the cart line; the order mock sends `title` as the backend does (E02-T30) |
| Order-status Web Push | backend ADR-050, E15-T04, E15-T08, E08-T16 | Built on the backend `sandbox/main` (E15-T04, E15-T08, E08-T16; flag `STORE_WEBPUSH_ENABLED`; not deployed to mnd-dev; a real push service is host-only). Bodies as answered for R22: VAPID key `503` when the channel is off; `POST /me/push-subscriptions` `201` `{id, createdAt}`, idempotent on the endpoint, `400` bad host or keys, `409` the 11th or another buyer's endpoint; `DELETE` `204`/`404`; preferences `{channels:[{channel, optedOut}]}`; push payload `{title{vi,en}, body{vi,en}, data{event, displayId, buyerStatus, path}}`, which `sw.js` shows (E02-T35) |
| Stall Zalo contact | backend ADR-048 D10, E19-T11 | Built on the backend `sandbox/main` (E19-T11; not deployed to mnd-dev; the live `openChat` check is host-only); read by E02-T11, ID pattern aligned by E02-T33 (a `.` is allowed) |
| Mini App origin allow-listed | backend ADR-048 D3; our `MARKET-REQ-2026-11-23-mini-app-origin` | Accepted (backend ADR-053 D6): `https://h5.zdn.vn`; device confirmation at E02-T08 |
| Mini App clusters nearest first, from a Zalo location token | our `MARKET-REQ-2026-11-23-zalo-location-token` (R7); [backend ADR-054](../backend-api/adr/054-cluster-discovery-zalo-location-token.md) | Accepted (backend ADR-054): `POST /local-market/clusters/nearby`; built on the backend `sandbox/main` (E02-T28, E19-T12; not deployed to mnd-dev; the live Zalo location check is host-only): the same clusters as `?lat=&lng=` without `distanceM` (each cluster keeps its own coordinates), `422` and `503` with `reason: LOCATION_TOKEN_INVALID` / `LOCATION_UNAVAILABLE`; used by E02-T15, mock aligned by E02-T34 |
| One stall's products (listings `stallId` filter) and `clusterId` on the stall profile | our `MARKET-REQ-2026-11-23-stall-products` (R8) | Accepted (backend ADR-051); built with E19-T04 (2026-11-26). The cluster-wide list hides stalls not operating at `at` (D3); items carry `stall.operatingAt` (D4) |
| The storefront key header: built code reads keys only from `Authorization: Bearer pk_…`, while the docs and our client use `X-API-Key` (§9.1) | our `MARKET-REQ-2026-11-24-storefront-key-header` (R9) | Accepted (backend ADR-053): `X-API-Key` for publishable keys, a person's bearer wins; our client complies; built (E02-T27, E10-T04-B) |
| Undocumented details of the built E19-T04 responses: `todayHours` time format, `locationLabel` joining and null, money as number or string, null `thumbnail` and variant `title`, the cluster detail shape, and when `401` occurs | our `MARKET-REQ-2026-11-27-storefront-contract-details` (R18) | Answered by [backend ADR-067](../backend-api/adr/067-storefront-response-formats.md) (2026-11-27), documentation only: `todayHours` `"HH:mm:ss"` in market time, read as its first five characters (D1); `locationLabel` `"<block>, <unit>"`, one part alone, or `null` (D2); money a JSON number (D3); `thumbnail` `null`, variant `title` non-blank (D4); cluster detail fields plus `adjacent`, no `distanceM` (D5); no credential, a refused token or an unknown key `401`, a secret key `403`, an unreached cluster `404` (D6; the client already expires the session only on a `401` for its own token, §9.1). `toStallProfile()` accepts `HH:mm`, `HH:mm:ss` and a fraction, and keeps `HH:mm`; the stall mock sends `"HH:mm:ss"` (E02-T30; the drift found 2026-11-27 is fixed) |

R1–R5 were answered by backend ADR-048–050 (ADR-003 D1; mapping in [the backend outcomes summary](BACKEND_OUTCOMES_PROCESSING_SUMMARY.md)). Until a row is built, the code uses a provisional mock, named `*.mock.js` and switched on only by an explicit development flag. Route modules live in `shared-logic/src/mocks/`, which owns the domain data, on top of the `api-client` mock transport (E02-T01, §5.4).

### 9.1 Using `@mnd-market/api-client` (E01-T03)

- Workspace packages are named `@mnd-market/<folder>`.
- `createApiClient({ baseUrl, fetchImpl, getApiKey, getAccessToken, onUnauthorized })` returns `get`, `delete` (path, init) and `post`, `put`, `patch` (path, body, init), where `init` is `{ query, headers, signal }`. Paths start with `/` and are relative to `baseUrl`; absolute URLs are refused so keys never go to another origin.
- Credentials: `getApiKey` supplies the storefront publishable key (`X-API-Key`, must start with `pk_`; ADR-003 D2, configured per environment since E02-T13), `getAccessToken` the in-memory session token. An explicit header in `init.headers` wins. `sk_` values and `X-Secret-Key` / `X-API-Secret` headers are refused before any request.
- `onUnauthorized({ accessToken })` runs only when a 401 answers a request that carried the session token.
- Mocks: `createMockFetch({ baseUrl, routes })` and `selectFetch({ useMocks, mockFetch, fetchImpl })` come from the separate entry `@mnd-market/api-client/mock-fetch`. Routes are keyed `"METHOD /path/:param"` and return `{ status, body }` with the full envelope. Only `useMocks === true` selects the mock.

## 10. Errors

`api-client` turns every failure into one `ApiRequestError` with `status`, `kind`, `errors` (`{ code, message, field }`, plus the additive `reason` of backend ADR-069 on cart and checkout refusals), `fieldErrors`, `formErrors`, `hasCode(code)`, `hasReason(name)` (the code or the reason), and `requestId` (`X-Request-Id`). `kind` comes from the status: 400 `validation`, 401 `unauthorized`, 403 `forbidden`, 404 `not-found`, 409 and 410 `conflict`, 422 `unprocessable`, 429 `rate-limited`, no response `network`, and anything else, including a 2xx body that is not a readable envelope, `server`. An aborted request rejects with the platform `AbortError`, not an `ApiRequestError`. Screens handle errors by `kind`, never by message text. Backend messages are shown only for validation, domain, and conflict errors.

## 11. Styling (ADR-001 D12)

- `packages/styles` (`@mnd-market/styles`, E01-T02) owns `_tokens.scss` (the `:root` custom properties: colours, type, spacing, radii, shadows, layers, sizes, motion), `_breakpoints.scss` (Sass variables `$breakpoint-mobile` 480px, `$breakpoint-tablet` 768px, `$breakpoint-desktop` 1024px; emits nothing), `_mixins.scss` (`from(name)`, `below(name)`, `flex-center`, `flex-between`, `grid-responsive`, `truncate`, `visually-hidden`; emits nothing), `_base.scss`, `fonts.scss`, `icons.scss`, and `index.scss`.
- Imports: each app's single style entry does `@use "@mnd-market/styles";` exactly once, which emits the tokens, base, font, and icon CSS. Component styles use `@use "@mnd-market/styles/mixins" as mx;` (and `/breakpoints` if they need the variables), which never repeats the tokens. The package resolves through its `exports` with the `sass` condition.
- Text uses the system font stack (`--font-family-base`); no text font is downloaded.
- Starting palette from the proposal: primary `#ff5722` (hover `#e64a19`), secondary `#2e7d32`, text `#212121`, muted `#757575`, background `#f5f5f5`, surface `#ffffff`, border `#e0e0e0`. They are defined only as tokens.
- Contrast (E01-T05): text colours meet WCAG AA 4.5:1 on `--color-bg` and `--color-surface`, and `styles.test.js` enforces it. The brand orange `#ff5722` (3.16:1 on white) is for icons, borders, and accents only. Text, links, and filled buttons use `--color-primary-strong` `#bf360c` (hover `--color-primary-strong-hover` `#a52e0a`). To pass, muted text moved from `#757575` to `#6b6b6b` and warning from `#b26a00` to `#975a00`.
- Each app has one style entry. It `@use`s `@mnd-market/styles`, then `@mnd-market/ui/styles` (ADR-002), then its own partials, which use tokens only.
- MDI: the font files are vendored in `packages/styles/fonts/` with their licence. `icons.scss` emits only the icons listed in its `$used` list; an unknown name fails the build.
- An icon's box is 1em square (`_icon-box.scss`, the `.mdi` rule), so its space is reserved before the icon font arrives (ADR-010 D2).
- **First paint (ADR-010, E02-T14):**
  - `buyer-web`'s frame rules (the shell, header, brand, navigation, main area, and the phone bottom bar) live in `apps/buyer-web/src/styles/_frame.scss`. `_layout.scss` uses it for the app; `src/styles/shell.scss` uses it with `@mnd-market/styles/critical` (tokens, base, icon box; no font or glyph classes) for the shell. Header, navigation, or main-area layout changes go into `_frame.scss`.
  - `apps/buyer-web/build/first-paint.js` (a Vite plugin) compiles `shell.scss`, fails the build on a literal colour outside `:root` or more than 8 kB, and inlines it in `index.html` just before the stylesheet link. In the build it marks the link `media="print" data-app-styles`, with a `<noscript>` copy. `src/app/app-styles.js` switches it to `all` and waits for it before React's first render.
  - `index.html` holds a static shell with `AppLayout`'s class names: the brand, the navigation labels (hidden from assistive technology, nothing interactive), and "Đang tải…". `e2e/first-paint.spec.js` checks that its header and navigation boxes equal the mounted ones within 1 px at 360 px and on desktop, for a first visit and a returning buyer, and that the mount shifts nothing. A new navigation item goes into both `NAV_ITEMS` and the shell.
  - A navigation label (`.app-nav__label` with `data-label`) is as wide as its bold form, so the navigation does not move when the current page changes.

## 12. Security and Personal Data

- No secret in any app, package, bundle, or `VITE_*` variable (ADR-001 D13). The Zalo app ID is public config.
- Tokens are kept in memory only. Browser storage holds only the cluster selection and the cart entries, with these exceptions. **The Mini App's device token (ADR-012 D3, superseding ADR-001 D7 and ADR-004 D4 for it):** the backend's `deviceToken` is kept in Zalo native storage under `mnd-market.zalo-device`, sent only in the body of `POST /auth/zalo-mini-app`, deleted on sign-out and when the backend no longer trusts it; the Zalo access token and phone token are never kept, and the session token stays in memory (a browser check asserts that storage holds none of them). The other two: **Guest cart tokens (ADR-005 D2, superseding ADR-001 D5 in part):** each guest cart's token is stored with its cart ID in `mnd-market.cart`, sent only as `X-Cart-Token`, and forgotten when the cart is claimed, replaced, completed, or refused. **Sign-in redirect state (ADR-004 D4):** during a web sign-in redirect, `oidc-client-ts` keeps its request state (PKCE verifier, `state`, nonce) in `sessionStorage` under `mnd-market.oidc.`, consumed and deleted at `/auth/callback`; stale entries are cleared at start-up. The backend's `deviceToken` is neither stored nor sent. A browser check records every storage write during sign-in and asserts that no token is ever written.
- The buyer's location (E02-T01) is asked for only after an explicit tap. It is sent as rounded `lat`/`lng` and kept only in component state and the in-memory query cache. It is never stored or logged.
- In the Mini App (E02-T15, ADR-013 D4), the Zalo location token and access token exist only inside the one call: sent in the request body, never in a URL, a header, a query key, the mutation cache, storage, or a log. The client never sees the position.
- Stall photos (ADR-008 D3, D6) are public stall data, shown only when platform staff approved them and only from the backend's `https` host (`http` on localhost in development, backend ADR-064 D6). The client never uploads, stores, or logs them, and loads them with plain `<img>` requests that carry no key or bearer (a browser check asserts it, E02-T18). R15 asks the backend to strip image metadata (GPS included) and to reject photos showing residents, children, apartment numbers, or documents.
- The payee's bank account number and holder name (VietQR instructions, ADR-007 D7) are a household seller's data. They are shown only to the order's buyer on the payment screen and kept only in the query cache. They are never logged, never put in a URL or a query key, and never in browser storage; a browser check records every storage write and asserts that none contains them. Instructions are requested only for a VietQR order awaiting payment.
- The buyer's own order address (block and unit, E02-T10) is shown only on that buyer's order detail and kept only in the query cache, which drops every order query when the session changes (`useOrderCacheReset`). It is never logged, stored, or put in a URL or a query key; a browser check asserts that no storage write contains it. The address's name and phone are never read.
- Delivery addresses (block and unit) and notes are sent to the backend and not cached outside the query cache. At checkout (ADR-006 D2) they live in the form's state, then on the backend cart (backend ADR-058, which never logs them, D12), which is how they survive the sign-in redirect; a browser check records every storage write during checkout and asserts that none contains them. No buyer phone or name is collected (ADR-006 D4).
- No personal data in client logs or error reports. This includes a stall's `zaloUserId` (ADR-003 D6).

## 13. Performance (ADR-001 D14)

Each phase gate records: the `buyer-web` production bundle sizes and FCP from a Lighthouse mobile run, and the `buyer-zalo-app` package size and cold start on a real device.

### Phase A baseline (E01-T07, 2026-11-23)

| App | Output | Size |
|---|---|---|
| `buyer-web` (`dist/`, 688 kB) | `vendor-react` | 230.38 kB (74.83 kB gzip) |
| | `vendor-data` | 27.40 kB (8.43 kB gzip) |
| | `index` | 10.43 kB (4.29 kB gzip) |
| | `states` | 3.84 kB (1.70 kB gzip) |
| | pages | 0.54 kB and 0.60 kB |
| | CSS | 9.38 kB (2.83 kB gzip) |
| | MDI font | 403.21 kB |
| `buyer-zalo-app` (`www/`) | whole package | 811,543 bytes (524,312 zipped), within the 3 MB budget; `vendor-zalo` (`zmp-sdk`) is 111.87 kB (30.83 kB gzip) |

- **FCP of `buyer-web`: median 1,784 ms over 5 runs (range 1,772–1,796 ms), over the 1.0 s budget.**
  - Measured with `yarn workspace @mnd-market/buyer-web measure:fcp` (`apps/buyer-web/scripts/measure-fcp.js`). It is an approximation of a Lighthouse mobile run, because Lighthouse is not installed:
    - `dist/` is served gzipped from localhost;
    - Chromium uses Lighthouse's DevTools-applied mobile throttling: 562.5 ms RTT, 1,474.56 kbps down, 675 kbps up, and the CPU slowed 4×;
    - the viewport is 412 × 823 at 1.75×.
  - **Timeline of one run:**
    - the HTML arrives at 569 ms;
    - the CSS and all JS start together at about 590 ms;
    - the CSS ends at 1,260 ms, and `vendor-react` ends at 1,674 ms;
    - first paint follows the JS at about 1,780 ms.
  - **Reason:** the HTML has no content, and on this profile even the external CSS alone ends after 1.0 s. Meeting the budget needs a first paint from the HTML itself, with an inline shell and critical CSS. Shrinking the JS alone will not do it.
- **`buyer-zalo-app` cold start:** not measured. It needs a real device and the user's Zalo account.

### First paint from the HTML (E02-T14, 2026-11-26)

- Before the task: median **2,064 ms** (runs 2,080, 2,064, 2,044, 2,068, 2,060), with the same script and profile as the baseline.
- After ADR-010 (`yarn workspace @mnd-market/buyer-web build && yarn workspace @mnd-market/buyer-web measure:fcp`): median **616 ms** over 5 runs (runs 624, 612, 616, 616, 628), **within the 1.0 s budget**. Two further runs of 5 gave medians of 616 ms and 620 ms.
  - The first paint is the shell, right after the HTML arrives (about 570 ms on this profile). It no longer waits for the external CSS or the JavaScript.
  - `index.html` is 8,261 bytes (2,977 gzip), of which the inline shell CSS is 5,224 bytes (budget 8 kB). The external CSS is 24.33 kB (4.90 kB gzip).
- Layout shift: CLS 0 when the app mounts over the shell, on the home route for a first visit, at 360 px and on desktop. For a returning buyer the frame shifts nothing, but home's own content moves once (about 0.012 on desktop) when the cluster's category row arrives above the fulfillment chips; that row has been shown only after its data loads since E02-T02.
- **Fixed by E02-T20 (2026-11-26):** the row keeps its height while the categories load (empty chip outlines, both apps). Returning buyer: total CLS 0 at 360 px and on desktop (desktop was 0.0125), now asserted in `apps/buyer-web/e2e/first-paint.spec.js`. Both apps' `discovery.spec.js` hold the categories response and check that the row's height and the fulfillment chips' position do not change when it arrives. A cluster with no categories still collapses the reserved row once (not measured; the mock has no such cluster).
- **Fixed by E02-T21 (2026-11-27):** that assertion failed about once in 8–15 desktop runs. The cause was a shift of 0.0000022 inside the "Đang tải món…" spinner's box, when the icon font arrived while the `loading` glyph was drawn. `LoadingState` now uses `Spinner` from `@mnd-market/ui`: a ring drawn in CSS (`currentcolor` border with one transparent side, rotating, 1em square), with no glyph. Measured: 5 failures in 40 runs before; 50/50 after, and the acceptance run `--repeat-each=50` passed 100/100 on desktop and 50/50 at 360 px. FCP median 624 ms (rerun; a first run gave 656 ms with `index.html` unchanged). The small spinners inside buttons keep the `loading` glyph: they appear only after a tap, which CLS excludes, and the font is loaded by then.


## 14. Open Questions

- The buyer status table (§7): answered by backend ADR-048 D6 (seven `buyerStatus` values).
- The Zalo contact form: answered by backend ADR-048 D10 (app-scoped Zalo user ID, never a phone).
- The Mini App's real `Origin` header must be confirmed on a device (`MARKET-REQ-2026-11-23-mini-app-origin`). It is due with the first Mini App task that calls a built route; E02-T01 calls the clusters only through the mock.
- R7: whether Zalo's location-token conversion also needs the buyer's Zalo access token. Answered by backend ADR-054: it does, but no sign-in is needed. Still open on the backend side: whether Zalo gives an access token to a buyer without user-info consent (ADR-054 D9(c)); until then the Mini App treats a missing token as "unavailable" (ADR-013 D5).
- Behind the buyer-web Nginx image, the backend receives `Host` set to its own name and the browser host in `X-Forwarded-Host`. A browser `POST` also sends `Origin: https://<market web host>`. Unverified: whether the backend then sees the request as same-origin (backend ADR-048 D3, "needs no CORS") or refuses it as cross-origin. Check against a running backend before the first buyer-web `POST` ships (E02-T04). If it refuses, ask the backend through a `MARKET-REQ`.
- Which login states the clients support besides a completed sign-in (`phoneVerificationRequired`, a second factor): decided for the web in E02-T05 (ADR-004) and for the Mini App in E02-T09 (ADR-012 D5): a missing phone signs in; a second factor or a device check after a declined phone is explained.
