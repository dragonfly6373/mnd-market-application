# E11-T02 Wallet Balance

## Metadata
- **Owner:** not assigned and autopilot agent (run 27)
- **Branch:** sandbox/main
- **Parent Epic:** [11-wallet-credit.md](11-wallet-credit.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-031](../../adr/031-wallet-credit.md); Storefront SAD §7.1
- **Backend Contracts:** backend note `2026-12-04-cart-wallet-credit.md`; backend ADR-089 (store run 37), aligned in run 28 (ADR-031 §6)
- **Prerequisites:** none open (user decision 2026-12-03 (Q10))
- **Status:** approved (autopilot, 2026-12-03, run 27)

## Objective
ADR-031 D4, D7: `useWalletBalance` over the PROVISIONAL `GET /me/wallet`, mock, balance line in `WalletCredit`, suggested amount.

## Acceptance Criteria
- [x] The balance shows and caps the suggested amount; a failed read hides it and keeps the control.
- [x] Both apps.
- [x] Lint, check:deps, the touched vitest files and the build pass; full suite: not run (scoped per testing plan).
- [x] No secrets or personal data stored or logged.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, run 27)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; `playwright test --list`: 0 (E11-T04). Full suite: not run (scoped per testing plan). vitest (`--maxWorkers=2`): `wallet.test.js` (12), `WalletCredit.test.jsx`, mocks suite, `Checkout.test.jsx` of both apps (web 8, Zalo 7+).
- **References Consulted:** store-api `WalletController`, `MyWalletResponse`, `WalletReadService`; backend ADR-089 (D3..D6 not filled yet).
- **Changes:** `toWallet`, `fetchWallet`, `useWalletBalance`, `walletKeys` (invalidated on a hold change and after placement); mock `GET /me/wallet`; both checkout pages pass the balance and cap the suggestion; ADR-031 §5 note. The real contract replaced the provisional `GET /me/wallet` shape: no longer provisional.
- **Blockers/Decisions:** no account-page entry (ADR-031 D9, ASSUMPTION needs user confirmation).
- **Next:** E11-T03.

### 2026-12-03 (run 28)
- Aligned with backend ADR-089 (store run 37); see [E11-T03](E11-T03-full-credit-checkout.md) and ADR-031 §6. Host gate: pending.
