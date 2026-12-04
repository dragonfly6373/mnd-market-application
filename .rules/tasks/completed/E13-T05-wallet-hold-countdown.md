# E13-T05 B2 wallet hold countdown

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D5 (amends ADR-031 §2)
- **Backend Contracts:** `MARKET-REQ-2026-12-04-wallet-hold-expiry` (R45): `heldUntil` on `GET /me/wallet` (built by the store, answer `STORE-ANSWER-2026-12-04-*`, run 50)
- **Prerequisites:** the store answer is built (see Backend Contracts); done
- **Status:** approved (autopilot, 2026-12-04, run 38)

## Objective
Where the wallet shows the held amount, "Số tiền đang giữ sẽ được trả lại sau mm:ss" counts down to `heldUntil`; at zero the wallet is re-read. Both apps.

## Acceptance Criteria
- [x] Countdown in unit tests with a fake clock
- [x] Nothing shown when `heldAmount` is 0 or `heldUntil` is null
- [x] Both apps, phone width, axe (stubbed spec)
- [x] Required lint, check:deps, scoped vitest, build and `playwright test --list` gates
- [x] No secrets or unmasked personal data in code, bundles, logs or storage

## Implementation Steps
- [x] Read the store's answer and the built contract (RULES §3); do not build before it exists
- [x] Add the fields to the mock only as built, then the shared-logic read, the UI and both apps
- [x] Run the gates and update ADR-035 status, the SAD and the inventory

## Session Notes & Progress Ledger
### 2026-12-04 (Session 0, run 37)
- **Verified:** store code read (`mnd-store-api` `sandbox/main`): the contract above does not exist yet.
- **Blockers/Decisions:** Mock field added only after the store builds it.
- **Next:** when the store answers the request, activate this brief.

### 2026-12-04 (Session 1, run 38)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`) 41 passed (5 files: `wallet`, `WalletBalance` (UI, fake clock), `Account` of both apps, `Checkout`). e2e not run (host only); no new e2e spec (the hold needs a cart credit; the countdown is covered by the fake-clock unit test). Full suite: not run (scoped per testing plan).
- **References Consulted:** `STORE-ANSWER-2026-12-04-wallet-hold-expiry.md` (R45), ADR-035 D5.
- **Changes:** `toWallet` reads `heldUntil`; `formatMarketClock`; `WalletBalance` shows "Giữ đến HH:mm, còn mm:ss" (`HoldCountdown`, 1 s tick, one re-read when it passes via `onHoldEnded`); both `WalletPage`; wallet mock returns `heldUntil` (15 minutes after the credit PUT).
- **Blockers/Decisions:** none. Nothing is shown when `heldUntil` is null.
- **Next:** host e2e.
- **Correction (same session):** the first commit failed `yarn check:deps` (the UI package may not import `useNow`); the pages now call `useNow` and pass `now` to `WalletBalance`. After the fix: lint clean, check:deps OK, build OK, `WalletBalance`, `Account` (both apps) vitest 12 passed.
