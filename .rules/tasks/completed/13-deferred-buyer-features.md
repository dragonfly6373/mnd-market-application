# Epic 13: Deferred Buyer Features

**Status:** COMPLETE (autopilot run 38, 2026-12-04): T01 to T08 done (T02 already delivered); host e2e of T03 to T06 and T08 PENDING (e2e runs on the host only)
**Phase:** F
**Goal and ownership:** three groups of deferred buyer features the user unparked on 2026-12-04 (~15:20), in both apps: A order list and returns, B wallet (read-only), C booking waitlist and tickets.
**Reading list:** [ADR-035](../../adr/035-deferred-buyer-features.md); [plan](../../plans/deferred-buyer-features-plan.md); [processing summary](../../specs/DEFERRED_FEATURES_PROCESSING_SUMMARY.md); ADR-023, ADR-029, ADR-031
**Prerequisites and boundaries:** Epics 07, 09, 11, 12 (complete). The five `MARKET-REQ-2026-12-04-…` requests (R43 to R47 in the [roadmap](../README.md)) were all built by the store (run 50) and answered in `/contracts/market-notes/STORE-ANSWER-2026-12-04-*.md`; the mocks mirror the built shapes. No new dependency; Vietnamese buyer-facing text; e2e host only. The staff check-in view for QR tickets belongs to `mnd-admin-webapp`.

## Tasks

- [x] E13-T01: A1, return status in the order list (D1). [brief](E13-T01-returns-in-order-list.md)
- [x] E13-T02: A2, per-line notes on a return: already delivered by E12-T01 (ADR-034 D1); no work (D2).
- [x] E13-T03: A3, return-window countdown (D3). [brief](E13-T03-return-window-countdown.md)
- [x] E13-T04: B1, read-only wallet history on the account page (D4). [brief](E13-T04-wallet-history.md)
- [x] E13-T05: B2, wallet hold countdown (D5). [brief](E13-T05-wallet-hold-countdown.md)
- [x] E13-T06: C1, first-in-line waitlist hold (D6). [brief](E13-T06-waitlist-first-in-line-hold.md)
- [x] E13-T07: C2, group size when joining a waitlist (D7). [brief](E13-T07-waitlist-group-size.md)
- [x] E13-T08: C3, QR ticket for a booking (D8). [brief](E13-T08-booking-qr-ticket.md)

## Verification Gates
Epic close (run 38): `yarn lint` clean, `yarn check:deps` OK, `yarn build` OK, full vitest (`--maxWorkers=2`) 1203 passed in 113 files; `playwright test --list` buyer-web 162 tests in 27 files, Mini App 69 in 25 files; e2e not run here (no browsers; host only).

`yarn lint`, `yarn check:deps`, changed vitest files and those of touched components (`--maxWorkers=2`), `yarn build`, `npx playwright test --list`; e2e host only. Full suite: runs when the epic closes.

## Notes
- 2026-12-04 (run 37): created with ADR-035 from the user decision; T01 and T07 built; five store requests filed; the epic stays open until the store builds R43 to R47 and the parked tasks are finished.
- 2026-12-04 (run 38): the store built R43 to R47 (store run 50); T03 (window countdown), T05 (hold countdown), T04 (wallet history), T08 (QR ticket, existing `QrCode`, no new dependency) and T06 (first-in-line hold) built in both apps; the epic is archived. The run-37 and store-run-50 user decisions turned the ASSUMPTION markers into CONFIRMED. Cross-module (record only): the staff scan and check-in view uses store `POST /stores/{storeId}/bookings/tickets/resolve` (mnd-admin-webapp, later).
