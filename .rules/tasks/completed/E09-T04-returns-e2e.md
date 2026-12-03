# E09-T04 Stubbed e2e for order returns

## Metadata
- **Owner:** not assigned and autopilot agent (run 24)
- **Branch:** sandbox/main
- **Parent Epic:** [09-order-returns.md](09-order-returns.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-029](../../adr/029-order-returns.md) D1–D5; Storefront SAD §4 J7
- **Backend Contracts:** built store routes (backend note `2026-12-04-order-returns-routes.md`); no MARKET-REQ
- **Prerequisites:** none open
- **Status:** approved (autopilot, 2026-12-04, run 25)

## Objective
`apps/buyer-web/e2e/returns.spec.js` and `apps/buyer-zalo-app/e2e/returns.spec.js` (strict: console errors fail, the expected `409` is named). After sign-in they navigate inside the app; server-confirmed controls are clicked and awaited; the Mini App root URL has no trailing slash.

## Acceptance Criteria
- [x] Two tests per app are written and listed; PASSED on host e2e (scoped gate + order specs) at 779c793 (orchestrator, 2026-12-04): `returns.spec.js` web 4/4 and Mini App 2/2; order specs web 12/12, Mini App 6/6 (log `logs/host-gate-market-scoped-779c793.log`).
- [x] Lint, check:deps, the touched vitest files and the build pass (ledger).
- [x] No secrets, price or unmasked personal data in code, bundles, logs or storage (ADR-029 D7).

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 24)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest (`--maxWorkers=2`) not run (host only); `npx playwright test --list` lists the specs in both apps; `yarn build` OK; `npx playwright test --list` lists the new specs; e2e skipped: host only; full suite: not run (scoped per testing plan).
- **References Consulted:** ADR-029, backend `OrderReturnController`, `OrderReturnService`, `OrderReturnView`, `ReturnRequestBody`.
- **Changes:** both `e2e/returns.spec.js`. **Host-only blocker:** run `returns.spec.js` in both apps.
- **Blockers/Decisions:** ASSUMPTIONs are recorded in ADR-029 (D1, D3, D4, D6).
- **Next:** the host runs both `returns.spec.js`; then approve and move this brief to `completed/`.

### 2026-12-04 (Session 2, run 25)
- **Verified:** PASSED on host e2e (scoped gate + order specs) at 779c793 (orchestrator, 2026-12-04): lint clean, vitest (changed) 763/763, build OK, `returns.spec.js` web 4/4 and Mini App 2/2, order specs web 12/12 and Mini App 6/6 (the order detail gained a returns read). Log `logs/host-gate-market-scoped-779c793.log`. Full suite: not run by the sandbox (scoped per testing plan); the orchestrator runs the full gate now that Epic 09 closes.
- **Changes:** status `approved`; brief and epic moved to `tasks/completed/`; links fixed.
- **Next:** none for this brief.
