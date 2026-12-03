# Epic 11: Wallet Credit

**Status:** ACTIVE (autopilot run 27)
**Phase:** F
**Goal and ownership:** a signed-in buyer applies wallet credit at checkout, sees the balance and the remaining total, and places a fully covered order without a payment provider, in both apps (user decision 2026-12-03 (Q10)).
**Reading list:** [ADR-031](../adr/031-wallet-credit.md); [plan](../plans/wallet-credit-plan.md); backend note `2026-12-04-cart-wallet-credit.md`
**Prerequisites and boundaries:** built credit routes. The balance route and provider-free placement are store run 37's: PROVISIONAL here (ADR-031 §3). No account-page entry, top-up or history.

## Tasks

- [x] E11-T01: credit on cart and checkout: totals, control, refusals, hold re-apply. [brief](completed/E11-T01-wallet-credit-control.md)
- [x] E11-T02: balance read and display. [brief](completed/E11-T02-wallet-balance.md)
- [x] E11-T03: full-credit checkout without a provider. [brief](completed/E11-T03-full-credit-checkout.md)
- [ ] E11-T04: stubbed e2e (strict) in both apps. [brief](backlog/E11-T04-wallet-e2e.md)

## Verification Gates
`yarn lint`, `yarn check:deps`, changed vitest files and those of touched components (`--maxWorkers=2`), `yarn build`, `npx playwright test --list`; e2e host only.

## Notes
- 2026-12-03: created by autopilot run 27.
