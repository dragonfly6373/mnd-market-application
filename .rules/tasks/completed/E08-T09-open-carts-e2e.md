# E08-T09 E2E for the Open Carts Restore

## Metadata
- **Owner:** not assigned and autopilot (sandbox-autopilot)
- **Branch:** sandbox/main
- **Parent Epic:** [08-multi-stall-chat-notifications.md](08-multi-stall-chat-notifications.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-027](../../adr/027-open-carts-list.md) D1–D4; [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D4
- **Backend Contracts:** backend `GET /me/carts` (R41, E21-T04, built); no open MARKET-REQ
- **Prerequisites:** E08-T07 (approved)
- **Status:** approved (autopilot, 2026-12-04); host e2e pending

## Objective
A browser spec in each app for the restore: a signed-in buyer on a fresh browser context with no local cart pointer sees the per-stall carts from `GET /me/carts` and the right header count, and a cart finished at checkout is not revived. Tests only.

## Acceptance Criteria
- [x] Web and Mini App specs exist (`apps/buyer-web/e2e/open-carts.spec.js`, `apps/buyer-zalo-app/e2e/open-carts.spec.js`; `npx playwright test --list`: web 120, Mini App 50).
- [x] The spec empties the local cart pointer, signs in again, navigates inside the app, and asserts the header count (sum of quantities), one stall card, the request log (`GET /me/carts`, a stall lookup for the open cart only).
- [x] The finished (ordered) cart's stall is never looked up and has no card.
- [x] Gates: `yarn lint`, `npx playwright test --list`.
- [ ] Run on the host (e2e is host only): pending the orchestrator.
- [x] No personal data written outside the cart store key being removed.

## Implementation Steps
- [x] Read ADR-027, the mock `GET /me/carts`, and the checkout specs.
- [x] Write both specs from the checkout flow, with the clock at 10:15 so both stalls are open.
- [x] Lint and list.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, autopilot run 22)
- **Verified:** `yarn lint` clean; `npx playwright test --list`: web 120 tests in 22 files, Mini App 50 in 20 files. E2E run: skipped, host only. Full suite: not run (scoped per testing plan).
- **References Consulted:** ADR-027, `carts.mock.js` (`GET /me/carts` lists open customer carts; the claim keeps every guest cart), `checkout.spec.js` of both apps.
- **Changes:** the two new spec files.
- **Blockers/Decisions:** none. The stand-in session ends at a full page load, so "fresh browser" is emulated by removing `mnd-market.cart` and signing in again.
- **Next:** host e2e of `open-carts.spec.js`.
- **Host evidence:** PASSED on host full gate at `1c46717` (orchestrator, 2026-12-04): lint clean, vitest 958/958, build OK, buyer-web e2e 120/120, buyer-zalo-app 50/50 (after test-only fix `1c46717`: the Mini App root URL has no trailing slash).
