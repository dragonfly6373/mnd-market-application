# Epic 11: Wallet Credit

**Status:** COMPLETED (autopilot run 27, 2026-12-03): T01–T04 approved; full vitest suite 107 files / 1067 tests passed; host e2e of `wallet.spec.js` PENDING (the orchestrator runs the full host gate)
**Phase:** F
**Goal and ownership:** a signed-in buyer applies wallet credit at checkout, sees the balance and the remaining total, and places a fully covered order without a payment provider, in both apps (user decision 2026-12-03 (Q10)).
**Reading list:** [ADR-031](../../adr/031-wallet-credit.md); [plan](../../plans/wallet-credit-plan.md); backend note `2026-12-04-cart-wallet-credit.md`
**Prerequisites and boundaries:** built credit routes. The balance route and `complete-with-credit` are store run 37's (backend ADR-089), built and aligned in run 28 (ADR-031 §6). No account-page entry, top-up or history.

## Tasks

- [x] E11-T01: credit on cart and checkout: totals, control, refusals, hold re-apply. [brief](E11-T01-wallet-credit-control.md)
- [x] E11-T02: balance read and display. [brief](E11-T02-wallet-balance.md)
- [x] E11-T03: full-credit checkout without a provider. [brief](E11-T03-full-credit-checkout.md)
- [x] E11-T04: stubbed e2e (strict) in both apps; host run PENDING. [brief](E11-T04-wallet-e2e.md)

## Verification Gates
`yarn lint`, `yarn check:deps`, changed vitest files and those of touched components (`--maxWorkers=2`), `yarn build`, `npx playwright test --list`; e2e host only.

## Notes
- 2026-12-03: created by autopilot run 27.
- 2026-12-03: closed by autopilot run 27. Full suite: 107 files, 1067 tests passed (2 workers). Existing promotion tests and e2e specs were scoped to the promotion group because the checkout now has two "Áp dụng" buttons. PROVISIONAL (align with store run 37): the provider-free placement and the paid-order read.
- 2026-12-03 (run 28): aligned with backend ADR-089 (store run 37); host gate pending. See ADR-031 §6.
