# Epic 13: Deferred Buyer Features

**Status:** OPEN (autopilot run 37, 2026-12-04): T01, T02, T07 delivered; T03 to T06 and T08 parked, waiting on the store
**Phase:** F
**Goal and ownership:** three groups of deferred buyer features the user unparked on 2026-12-04 (~15:20), in both apps: A order list and returns, B wallet (read-only), C booking waitlist and tickets.
**Reading list:** [ADR-035](../adr/035-deferred-buyer-features.md); [plan](../plans/deferred-buyer-features-plan.md); [processing summary](../specs/DEFERRED_FEATURES_PROCESSING_SUMMARY.md); ADR-023, ADR-029, ADR-031
**Prerequisites and boundaries:** Epics 07, 09, 11, 12 (complete). Parked tasks wait on five `MARKET-REQ-2026-12-04-…` requests (R43 to R47 in the [roadmap](README.md)); no PROVISIONAL mock of a backend shape that does not exist. No new dependency; Vietnamese buyer-facing text; e2e host only. The staff check-in view for QR tickets belongs to `mnd-admin-webapp`.

## Tasks

- [x] E13-T01: A1, return status in the order list (D1). [brief](completed/E13-T01-returns-in-order-list.md)
- [x] E13-T02: A2, per-line notes on a return: already delivered by E12-T01 (ADR-034 D1); no work (D2).
- [ ] E13-T03: A3, return-window countdown (D3). **Waiting on store: R43.** [brief](backlog/E13-T03-return-window-countdown.md)
- [ ] E13-T04: B1, read-only wallet history on the account page (D4). **Waiting on store: R44.** [brief](backlog/E13-T04-wallet-history.md)
- [ ] E13-T05: B2, wallet hold countdown (D5). **Waiting on store: R45.** [brief](backlog/E13-T05-wallet-hold-countdown.md)
- [ ] E13-T06: C1, first-in-line waitlist hold (D6). **Waiting on store: R46; Q1 (hold duration) open.** [brief](backlog/E13-T06-waitlist-first-in-line-hold.md)
- [x] E13-T07: C2, group size when joining a waitlist (D7). [brief](completed/E13-T07-waitlist-group-size.md)
- [ ] E13-T08: C3, QR ticket for a booking (D8). **Waiting on store: R47.** [brief](backlog/E13-T08-booking-qr-ticket.md)

## Verification Gates
`yarn lint`, `yarn check:deps`, changed vitest files and those of touched components (`--maxWorkers=2`), `yarn build`, `npx playwright test --list`; e2e host only. Full suite: runs when the epic closes.

## Notes
- 2026-12-04 (run 37): created with ADR-035 from the user decision; T01 and T07 built; five store requests filed; the epic stays open until the store builds R43 to R47 and the parked tasks are finished.
