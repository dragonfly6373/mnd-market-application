# E11-T04 Wallet E2E Specs

## Metadata
- **Owner:** not assigned and autopilot agent (run 27)
- **Branch:** sandbox/main
- **Parent Epic:** [11-wallet-credit.md](11-wallet-credit.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-031](../../adr/031-wallet-credit.md); Storefront SAD §7.1
- **Backend Contracts:** backend note `2026-12-04-cart-wallet-credit.md`; backend ADR-089 (store run 37), aligned in run 28 (ADR-031 §6)
- **Prerequisites:** none open (user decision 2026-12-03 (Q10))
- **Status:** approved (autopilot, 2026-12-03, run 27)

## Objective
Strict-stub Playwright specs in both apps for apply, remove, refusal, balance and full-credit checkout; the host runs them.

## Acceptance Criteria
- [x] Specs listed by `npx playwright test --list`; any EXPECTED_404 rule records the console location URL.
- [x] Lint, check:deps, the touched vitest files and the build pass; full suite: not run (scoped per testing plan).
- [x] No secrets or personal data stored or logged.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, run 27)
- **Verified:** `yarn lint` clean; `npx playwright test --list` in `apps/buyer-web` and `apps/buyer-zalo-app`: `wallet.spec.js` lists 2 tests per project (phone-360, desktop). **e2e not run here (host only): host run PENDING.** Full suite: see the epic note.
- **References Consulted:** `promotion.spec.js` of both apps (sign-in stub, console rule), mock `serveMockApi`.
- **Changes:** `apps/buyer-web/e2e/wallet.spec.js`, `apps/buyer-zalo-app/e2e/wallet.spec.js` (strict stubs; guest has no control, balance, apply, refusal above the total, remove, storage check, full-credit placement).
- **Blockers/Decisions:** no expected 404 in these specs, so no console location URL rule; the afterEach lets only 403 and 409 console errors through. Host run needed.
- **Next:** host e2e run of `wallet.spec.js` plus the full gate (epic closes).

### 2026-12-03 (run 28)
- Aligned with backend ADR-089 (store run 37); see [E11-T03](E11-T03-full-credit-checkout.md) and ADR-031 §6. Host gate: pending.
