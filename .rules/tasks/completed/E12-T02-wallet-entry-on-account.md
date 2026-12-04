# E12-T02 Wallet Entry on the Account Page

## Metadata
- **Owner:** not assigned and autopilot agent (run 34)
- **Branch:** sandbox/main
- **Parent Epic:** [12-unparked-buyer-features.md](../12-unparked-buyer-features.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-034](../../adr/034-unparked-buyer-features.md) D2 (amends ADR-031 D9); Storefront SAD §4 J12
- **Backend Contracts:** built `GET /me/wallet` (backend ADR-089 D2), read by `useWalletBalance` (Epic 11)
- **Prerequisites:** Epic 11 (approved)
- **Status:** approved (autopilot, 2026-12-04, run 34)

## Objective
Neither app had an account page or a wallet screen (only an account menu). This task adds `/account` ("Tài khoản của tôi") with a wallet row (spendable balance, loading, error with retry, zero states) and `/account/wallet` ("Ví của tôi", balance and held amount), plus a "Tài khoản của tôi" item in the account menu, in both apps. Exclusions: top-up, history, hold countdown.

## Acceptance Criteria
- [x] Signed out: sign-in prompt, no wallet read. Signed in: the balance and a link "Xem ví" to the wallet screen (both apps' `Account.test.jsx`, axe clean).
- [x] Loading, read error (retry button, the link stays) and zero ("Ví của bạn chưa có số dư.") states.
- [x] Both apps, 360 px specs listed (`account.spec.js`: web 1 test, Zalo 1 test); host e2e PENDING.
- [x] Lint, check:deps, touched vitest files (10 new tests, app shell tests, styles test), build.
- [x] The balance is shown only; never stored or logged.

## Implementation Steps
- [x] `Account.jsx` (`WalletEntry`, `WalletBalance`), `_account.scss`, icons `wallet-outline`, `phone-outline`, `account-outline`, `pencil-outline` (the last two for E12-T03).
- [x] `AccountPage`, `WalletPage`, routes and menu item in both apps.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 34)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`): both `Account.test.jsx` 10 passed, `apps/*/src/app` and `packages/ui/src/styles` 18 passed; `playwright test --list account`: web 2 (two projects), Zalo 1. e2e not run (host only). Full suite: not run (scoped per testing plan).
- **References Consulted:** `wallet.js`, `AppLayout.jsx` of both apps, ADR-031 D9, ADR-034 D2.
- **Changes:** see the objective; `packages/ui/src/components/Account.jsx`, both apps' pages, routes, layouts, specs.
- **Blockers/Decisions:** ASSUMPTION (needs user confirmation): the "wallet screen" did not exist, so a minimal one (`/account/wallet`) is added; it shows the available balance and the held amount when above 0, and says the buyer chooses the credit at checkout.
- **Next:** E12-T03.

### 2026-12-04 (Session 2, run 35): host e2e evidence
- **Verified (orchestrator, host):** FULL gate at `113341f`: vitest 1125/1125; scoped re-gate at `00178d6`: buyer-web e2e 12/12, Zalo e2e 24/24 (logs `logs/host-gate-market-full-113341f.log`, `logs/host-gate-market-scoped-00178d6.log`). The host e2e found two real bugs and one spec issue, fixed by the orchestrator: `113341f` (set-primary aria-label now starts with its visible text, `Đặt làm số chính: <name>`, axe label-content-name-mismatch; Zalo specs' `getByText('Tài khoản')` also matched the new "Tài khoản của tôi" menu item, so such locators are now `{ exact: true }`) and `00178d6` (`.order-returns__status--received` text now `--color-primary-strong`, axe color-contrast).
- **Next:** none for this task (approved).
