# E13-T04 B1 wallet history

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D4 (amends ADR-031 §2)
- **Backend Contracts:** `MARKET-REQ-2026-12-04-wallet-transaction-history` (R44): `GET /me/wallet/transactions` (built by the store, answer `STORE-ANSWER-2026-12-04-*`, run 50)
- **Prerequisites:** the store answer is built (see Backend Contracts); done
- **Status:** approved (autopilot, 2026-12-04, run 38)

## Objective
A read-only list of wallet movements on the wallet screen (opened from the account row of E12-T02): type in Vietnamese, signed amount, date, related order link, "Xem thêm" paging. No top-up, no withdrawal. Both apps.

## Acceptance Criteria
- [x] Loading, empty, error and signed-out states
- [x] Unknown `type` shown as "Giao dịch ví"
- [x] Both apps, phone width, axe (stubbed spec); nothing persisted or logged
- [x] Required lint, check:deps, scoped vitest, build and `playwright test --list` gates
- [x] No secrets or unmasked personal data in code, bundles, logs or storage

## Implementation Steps
- [x] Read the store's answer and the built contract (RULES §3); do not build before it exists
- [x] Add the fields to the mock only as built, then the shared-logic read, the UI and both apps
- [x] Run the gates and update ADR-035 status, the SAD and the inventory

## Session Notes & Progress Ledger
### 2026-12-04 (Session 0, run 37)
- **Verified:** store code read (`mnd-store-api` `sandbox/main`): the contract above does not exist yet.
- **Blockers/Decisions:** Wording of each `type` is decided when the store fixes the list.
- **Next:** when the store answers the request, activate this brief.

### 2026-12-04 (Session 1, run 38)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`): `wallet` 22, `WalletBalance` (UI) 4, `Account` of both apps 16 (all passed); `playwright test --list` buyer-web `wallet.spec.js` 6, Mini App `account.spec.js` 2. e2e not run (host only). Full suite: not run (scoped per testing plan).
- **References Consulted:** `STORE-ANSWER-2026-12-04-wallet-transaction-history.md` (R44), ADR-035 D4.
- **Changes:** `toWalletTransaction`, `fetchWalletTransactionsPage`, `useWalletHistory`, `walletTransactionLabel` (REFUND "Hoàn tiền trả hàng", SPEND "Dùng cho đơn hàng", BONUS "Thưởng vào ví", ADJUSTMENT "Điều chỉnh số dư", else "Giao dịch ví"); UI `WalletHistory` + styles; both `WalletPage` (history under the balance on the wallet screen opened from the account row); mock `GET /me/wallet/transactions` (24 seeded rows, a spend added when an order is paid with credit); e2e added.
- **Blockers/Decisions:** CONFIRMED by user decision 2026-12-04: `credit` is `ADJUSTMENT`, `SPEND` has `balanceKind: null` (store ADR-098 D3). `balanceKind` is not shown. Nothing is persisted.
- **Next:** host e2e.
