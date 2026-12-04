# E02-T08 Phase 1 Acceptance Gate

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D1, D6, D14; [ADR-003](../../adr/003-backend-storefront-contracts.md); [Plan](../../plans/storefront-plan.md) §4 Phase B exit
- **Backend Contracts:** Backend E19-T02, E19-T04, E07-T18, E07-T19, E07-T20, E08-T15, E06-T13 built; storefront key per environment; R6 Mini App origin configured; R8 (stall products) and R9 (storefront key header) answered and applied; the OIDC issuer and client ID per environment, with self-registration on (ADR-004)
- **Prerequisites:** E02-T13, E02-T01..T07, E02-T14
- **Host run (user decision 2026-12-04):** on physical Zalo hardware right after the host Zalo App Secret Key rotation.
- **Status:** blocked (parked 2026-12-01: waiting for the mnd-dev backend rebuild from backend `17732ca`)

## Objective
Close Phase B: run J1–J6 on the web and J1–J4 in the Mini App against the real backend with mocks off; verify the D6 dialog; measure the D14 budgets (FCP with `measure:fcp`, the Zalo package size, and cold start on a real device with the user); confirm the Mini App `Origin` on a device and close or amend R6. Fix only what the gate exposes; a budget that still fails is recorded with a follow-up task.

## Acceptance Criteria
- [ ] Each journey step passes against the real backend, recorded with environment and backend versions
- [ ] D14 measurements recorded in SAD §13; any failing budget has a follow-up task
- [ ] R6 outcome recorded in `tasks/README.md` and ADR INDEX
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [x] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-27 (activation check, not activated)
- **Verified:** local prerequisites E02-T01..T07, E02-T13, E02-T14 approved. Backend: E19-T02, E19-T04, E07-T20, E07-T21, E03-T13, E06-T13, E08-T06-B, E02-T24, E02-T27, E10-T04-B completed; **E07-T18, E07-T19, E08-T15 not started; E07-T22, E08-T17 in backlog**; E02-T25 not started.
- **Blockers/Decisions:** J4–J6 cannot run against the real backend, so this gate was not activated (RULES §8). The user chose to add E02-T22 (align J1–J3 with E19-T02 and E19-T04) meanwhile. This gate also carries the real-Zalo-client checks: R6 `Origin`, `<dialog>` in the webview, and the stall photo host (E02-T18).
- **Next:** recheck the backend tasks above before activating.

### 2026-11-27 (backend recheck, not activated)
- **Verified:** backend `tasks/` and `adr/INDEX.md` read. Since the last check, E07-T18 (approved 2026-11-27), E08-T18, E19-T14, E19-T15, E19-T16 and E03-T14 are complete. **E07-T19 active (awaiting startup approval); E07-T22, E08-T17 in backlog; E08-T15, E02-T25 not started.** R18 answered (backend ADR-067), R19 answered (backend ADR-066); R20 still unprocessed in the backend's `input/`.
- **Blockers/Decisions:** J4–J6 still cannot run against the real backend: stall cart rules (E07-T19), the cart fulfillment details (E07-T22, E08-T17) and the payment instructions route (E08-T15) are not built. ADR-067 D1 shows drift that this gate would hit on J3: `todayHours` arrives as `"HH:mm:ss"`, which `toStallProfile()` drops. A follow-up alignment task was proposed to the user (Epic 02 notes, 2026-11-27).
- **Next:** recheck E07-T19, E07-T22, E08-T15 and E08-T17 before activating.

### 2026-11-27 (backend recheck 2, not activated)
- **Verified:** backend `tasks/`, `adr/INDEX.md` and git log (to `da8ca38`) read. **E07-T19 complete** (approved 2026-11-27, `3cf917e`) and **E07-T22 complete** (approved 2026-11-27, `71b8882`). **E08-T17 activated in the backend during this check** (brief in `active/`, uncommitted OMS changes, not built); **E08-T15 and E02-T25 not started** (E02-T25 has no brief). R20 still unprocessed in the backend's `input/`; no backend ADR after ADR-067.
- **References Consulted:** backend `tasks/completed/E07-T19-stall-cart-rules.md`, `E07-T22-stall-cart-fulfillment-details.md`, `tasks/08-orders.md`, `tasks/README.md`; Cart SAD §12, §15; ADR-058 D1, D2, D7; backend code `CartStallRules.java`, `CartCheckoutService.java`, `ApiErrorCode.java`; ours `packages/shared-logic/src/checkout/checkout.js`, `carts/carts.js`, `packages/api-client/src/errors.js`.
- **Blockers/Decisions:** J5 pickup still fails at order creation until E08-T17 is built; J6 has no route without E08-T15; the Mini App sign-in has no route without E02-T25. **New drift:** the built cart sends its refusals as `403 VALIDATION_ERROR` or `409 DOMAIN_CONFLICT`, with the reason only in the message and the log, so our `hasCode('signInRequired' | 'stallNotOperating' | 'fulfillmentModeUnavailable')` never matches: a guest checkout would show a generic failure, and a closed stall or withdrawn mode would reset, prepare again, then show "cart changed". R21 (`MARKET-REQ-2026-11-27-cart-refusal-reason-codes.md`) asks for an additive `reason` on the error entry. The interim client fallback (a `403` at stall checkout → sign in; re-read the cart after a `409`) is fixed in this gate or in its own task, as the user chooses.
- **Next:** recheck E08-T17, E08-T15, E02-T25, R20 and R21 before activating.

### 2026-12-01 (Session 1, activated)
- **Verified:** backend `tasks/` and git log (to `17732ca`) read. Since the last check these backend tasks are built: **E08-T17** (stall pickup and buyer note, `b404732`), **E08-T15** (`GET /orders/{orderId}/payment-instructions` and cancel-uncollected, `182477d`), E09-T06, E09-T08, E07-T23 (COD collection authorization), E08-T19, E09-T10, and **E19-T05** (the backend's phase 1 end-to-end gate, approved 2026-12-01, `009443d`). **E02-T25 not started**, so the Mini App runs J1–J4 only, which need no sign-in. R20 and R21 are still unprocessed in the backend's `input/`. There is no backend ADR after ADR-067.
- **References Consulted:** backend `tasks/completed/E08-T15-payment-instructions-cancel-uncollected.md`, `E08-T17-stall-pickup-buyer-note.md`, `E19-T05-phase1-acceptance-gate.md`; backend `tasks/19-local-market.md`, `tasks/README.md`.
- **Changes:** brief moved from `backlog/` to `active/`; epic link updated.
- **Blockers/Decisions:** user decisions 2026-12-01: activate this gate now, and fix the R21 interim fallback inside this gate, marked provisional until R21 is answered: a `403` at stall checkout sends the buyer to sign in, and a `409` re-reads the cart. Steps that need the user: the local backend and Keycloak stack, and a real Zalo device for the R6 `Origin`, `<dialog>`, the photo host, and cold start. Known mock differences to check here (Epic 02 notes, 2026-11-27): single-variant `title: null`, and the overnight hours of `stl_mock_sunview`.
- **Next:** after the startup statement is approved, compare the payment-instructions and order-detail adapters with the built E08-T15 and E08-T17 responses, then the R21 fallback, then the live run.

### 2026-12-01 (Session 1, checkpoint 1: built contracts and the R21 fallback)
- **Verified:**
  - Compared with backend code at `17732ca`: `OrderPaymentInstructions` (`orderId, displayId, providerId, qrPayload, amount {amount, currencyCode}, reference, payee {bankBin, bankName, accountNumber, accountName}, state`; `state` is `BuyerPaymentState` with `@JsonValue` lower case; payload, reference and payee `null` outside `pending_collection`): matches `toPaymentInstructions()` and the mock, no change. `BuyerOrderDetail.fulfillment` is now `{mode, state, note}` (`BuyerOrderDetailFulfillment`, E08-T17); we do not read `note`, and J7 does not show it; the mock now sends it.
  - Refusals in the built cart: `CartStallRules.requireCheckoutAllowed` throws `ForbiddenException` (`403 VALIDATION_ERROR`) for a guest stall cart, and `ConflictException` (`409 DOMAIN_CONFLICT`) for a stall not operating, on a line add, on a quantity increase (`requireOperatingForLine`) and at checkout; `CartCheckoutService` sends the withdrawn mode, provider not offered, incomplete totals, and `notPrepared` as `DOMAIN_CONFLICT`; `CartService` sends a completed cart as `DOMAIN_CONFLICT`, and "Cart access is not permitted" as `403 VALIDATION_ERROR`.
  - `yarn lint` passes; `yarn test` 50 files, 458/458 (was 452 before the new tests); `yarn check:deps` "Dependency direction OK."; `yarn build` passes; `yarn test:e2e` 64/64 web and 20/20 Zalo; `git diff --check` clean.
- **References Consulted:** backend `oms/dto/OrderPaymentInstructions*.java`, `BuyerOrderDetail.java`, `BuyerOrderDetailFulfillment.java`, `payment/dto/BuyerPaymentState.java`, `cart/service/CartStallRules.java`, `CartCheckoutService.java`, `CartService.java`, `common/exception/ForbiddenException.java`, `ConflictException.java`; our R21; Storefront SAD §6, §9, §10.
- **Changes:**
  - `api-client` `errors.js`: keeps an R21 `reason` on an error entry when one is sent; `hasReason(name)` matches the code or the reason.
  - `shared-logic` `carts.js`: `StallNotOperatingError`, `isStallNotOperating()`, `checkStall()`, `isUnexplainedConflict()`; a line add or a quantity increase refused with an unexplained `409` reads the stall profile.
  - `checkout.js`: a guest `403` becomes sign-in; an unexplained `409` at preparation reads the cart, then the stall, before the single reset; a `409` at completion reads both too; named reasons through `hasReason`.
  - `ui` `Cart.jsx`: `cartErrorCopy` uses `isStallNotOperating`.
  - Mocks: `carts.mock.js` sends the built codes (`403 VALIDATION_ERROR`, `409 DOMAIN_CONFLICT`), refuses a quantity increase at a closed stall, and checks sign-in, the stall and the mode again at completion; `orders.mock.js` adds `fulfillment.note` to the detail. Payment-instructions comments are no longer provisional.
  - Tests: `client.test.js` (+1), `carts.test.js` (+2, 1 rewritten), `checkout.test.js` (+4, 2 updated).
  - Storefront SAD §6 rule 7, §9 status rows (2026-12-01), §10; `tasks/README.md` R21 row.
- **Blockers/Decisions:** the fallback stays provisional until R21 is answered. The live run needs the user to do two things: start the local backend stack, and provide the storefront key and the OIDC client ID for `buyer-web`. The real-device Zalo checks also need the user.
- **Next:** check the two known mock differences (single-variant `title: null`, overnight hours on `stl_mock_sunview`), then the live run of J1–J6 on the web and J1–J4 in the Mini App against the local backend.

### 2026-12-01 (Session 1, checkpoint 2: variant titles and mock hours)
- **Verified:** backend `StaffVariantCreateRequest.title` is `@NotBlank` (the merchant types every variant title), and V057 has `CK_stall_operating_day_hours CHECK (closing > opening)`. `yarn lint` passes; `yarn test` 50 files, 462/462; `yarn check:deps` OK; `yarn build` passes (both apps); `yarn test:e2e` 64/64 web and 20/20 Zalo; `git diff --check` clean.
- **References Consulted:** backend ADR-067 D4; `catalog/dto/StaffVariantCreateRequest.java`; `V057__localmarket_schema.sql`; Epic 02 notes 2026-11-27; `ui` `Cart.jsx`, `Orders.jsx`.
- **Changes:** `utils/format.js` `variantOption()` (exported); `toCart()` and `toOrderLine()` hide a variant title that only repeats the dish name, ignoring case, spaces and accents. User decision 2026-12-01: hide when it repeats. `listings.mock.js`: a product's only variant is titled with the product title, and `stl_mock_sunview` is open 17:00–23:30 instead of 18:00–02:00. Tests: `utils.test.js` (+3), `orders.test.js` (+1). Storefront SAD §6 rule 8; Epic 02 note.
- **Blockers/Decisions:** none new.
- **Next:** the live run against the local backend (needs the user: the backend dev stack and seed, a storefront key, and the OIDC client for `buyer-web`), then the D14 measurements and the real-Zalo-device checks.
- **Decision (2026-12-01):** the running `mnd-dev-*` containers were built on 2026-11-25, before backend E07-T19, E07-T22, E08-T17 and E08-T15, so the live run waits. The user will rebuild the mnd-dev deployment from backend `17732ca` and give the gateway URL; the agent does not redeploy it.

### 2026-12-01 (Session 1, parked)
- **Verified:** checkpoints 1 and 2 above; all local gates passed at checkpoint 2.
- **Changes:** brief moved from `active/` back to `backlog/` with the status `blocked`, so another task can be activated on `main` (RULES §4: one active brief per engineer and branch). The code from checkpoints 1 and 2 is kept as is; committed on `main` with the parked brief (user decision 2026-12-01).
- **Blockers/Decisions:** user decision 2026-12-01: park this gate and move on to the next task. To resume, the user must provide:
  - the mnd-dev deployment rebuilt from backend `17732ca` (or later), and its gateway URL;
  - `VITE_STOREFRONT_PUBLISHABLE_KEY`, `VITE_OIDC_ISSUER` and `VITE_OIDC_CLIENT_ID`, set locally by the user and never committed;
  - a test buyer;
  - seed data with an open stall, dishes and a VietQR payee;
  - later, a real Zalo device.
  Before resuming, also recheck R20, R21 and backend E02-T25.
- **Next (on resume):** move the brief back to `active/` with the status `active`, recheck the backend, then run the live J1–J6 (web) and J1–J4 (Mini App) with the mocks off, recording the backend version, then the D14 measurements and the device checks.
- **Resume prompt:**
  ```text
  Read .rules/RULES.md and .rules/tasks/README.md.
  Resume E02-T08 from .rules/tasks/backlog/E02-T08-phase-1-gate.md (parked, blocked on the mnd-dev backend rebuild).
  Report the last verified checkpoint and blockers, then continue with the live run against <gateway URL>.
  ```

### 2026-12-01 (resume check, not activated)
- **Verified:**
  - `docker ps` and `docker image inspect mnd/store-api:dev`: `mnd-dev-store-api-1` still runs the image built 2026-11-25 03:56, and the gateway, Keycloak and `buyer-web` containers are also from 2026-11-25. The mnd-dev deployment is **not rebuilt**.
  - Backend git log to `31fd436`: after `17732ca` come only E09-T11 (staff fulfillment planning reads) and backend E02-T19 (staff publishable-key management); no buyer contract changed. No backend ADR after ADR-067.
  - R20 and R21 are still unprocessed in the backend's `input/`. Backend E02-T25, E19-T11, E02-T28 and E19-T12 are not started (no briefs; unticked in `tasks/19-local-market.md` and `tasks/README.md`).
- **References Consulted:** backend `git log`, `input/`, `adr/`, `tasks/README.md`, `tasks/19-local-market.md`, `tasks/active/`, `tasks/backlog/`.
- **Changes:** this ledger entry and the R20 and R21 rows in `tasks/README.md`. The brief stays in `backlog/` with the status `blocked`.
- **Blockers/Decisions:** the blockers listed under "parked" still apply. The Mini App part stays J1–J4 only. The `openChat` (E02-T11) and `getLocation` (E02-T15) device checks are skipped until backend E19-T11 and E19-T12 exist; those tasks keep their marked mocks. Backend E02-T19 may be how the user issues the storefront publishable key.
- **Next:** on the user's backend commit and gateway URL, follow "Next (on resume)" above.

### 2026-12-01 (resume check 2, not activated)
- **Verified:**
  - `docker ps`: `mnd-dev-store-api-1` still runs `mnd/store-api:dev` built 2026-11-25 03:56; the gateway, Keycloak and `buyer-web` containers are from 2026-11-25 too. **Not rebuilt.** The kick-off prompt still had the `<commit>` and `<gateway URL>` placeholders.
  - Root `local.env` (gitignored, last changed 2026-11-23; key names and non-secret values read only): `VITE_USE_MOCKS=true`, `VITE_API_BASE_URL=/api`, `API_PROXY_TARGET=http://localhost:8081` (no container publishes 8081), a `pk_` storefront key; **no `VITE_OIDC_ISSUER` or `VITE_OIDC_CLIENT_ID`**.
  - Backend head still `31fd436`; no ADR after ADR-067; its uncommitted work is E05-T11 (staff price lists), with no buyer contract. R20 and R21 still unprocessed in the backend's `input/`. Backend E02-T25, E19-T11, E02-T28 and E19-T12 not started.
- **Changes:** this ledger entry only. The brief stays in `backlog/` with the status `blocked`.
- **Blockers/Decisions:** unchanged from "parked".
- **Next:** unchanged: the user rebuilds mnd-dev from backend `31fd436` (or later), gives its gateway URL, and sets the OIDC values, the proxy target and `VITE_USE_MOCKS=false` in `local.env`.
