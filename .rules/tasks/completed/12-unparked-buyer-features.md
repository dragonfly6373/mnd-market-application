# Epic 12: Unparked Buyer Features

**Status:** COMPLETE (autopilot run 36, 2026-12-04): T01 to T04 approved; host e2e of E12-T04 slice 2 PENDING
**Phase:** F
**Goal and ownership:** four buyer features the user unparked on 2026-12-04 (~13:10), in order, in both apps: return reason and note, wallet entry on the account page, buyer contact phones, search refinements (blocked on the store).
**Reading list:** [ADR-034](../../adr/034-unparked-buyer-features.md); [plan](../../plans/unparked-buyer-features-plan.md); [processing summary](../../specs/UNPARKED_FEATURES_PROCESSING_SUMMARY.md); ADR-029, ADR-030, ADR-031
**Prerequisites and boundaries:** Epics 09 to 11 (complete). Built store routes for T01 to T03; T04 needs new store fields (`MARKET-REQ-2026-12-04-search-refinements`). No new dependency; Vietnamese buyer-facing text; e2e host only.

## Tasks

- [x] E12-T01: return reason picker and per-line note (D1). [brief](E12-T01-return-reason-and-note.md)
- [x] E12-T02: wallet entry on the account page (D2). [brief](E12-T02-wallet-entry-on-account.md)
- [x] E12-T03: buyer contact phones screen (D3). [brief](E12-T03-buyer-contact-phones.md)
- [x] E12-T04: search refinements (D4): category filter, price on a hit, price range; region not needed in the UI; the fulfillment filter is closed (listing route only). [brief](E12-T04-search-refinements.md)

## Verification Gates
`yarn lint`, `yarn check:deps`, changed vitest files and those of touched components (`--maxWorkers=2`), `yarn build`, `npx playwright test --list`; e2e host only. Full suite: not run (scoped per testing plan).

## Notes
- 2026-12-04 (run 36): T04 slice 2 built on the store answer (backend ADR-095); full suite 112 files, 1146 tests passed; epic complete.
- 2026-12-04: created by autopilot run 34 from the user decision (input kept until the epic closes, RULES §12).
- 2026-12-04 (run 37): host FULL gate at `71c4843` passed (lint, vitest 1146/1146, build, buyer-web 154/154, buyer-zalo-app 66/66; `logs/host-gate-market-full-71c4843.log`, exit=0). E12-T04 slice 2 host e2e no longer pending.
