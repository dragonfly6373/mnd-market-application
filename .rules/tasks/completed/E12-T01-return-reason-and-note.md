# E12-T01 Return Reason Picker and Per-Line Note

## Metadata
- **Owner:** not assigned and autopilot agent (run 34)
- **Branch:** sandbox/main
- **Parent Epic:** [12-unparked-buyer-features.md](../12-unparked-buyer-features.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-034](../../adr/034-unparked-buyer-features.md) D1 (amends ADR-029 D3, D4); Storefront SAD §4 J7
- **Backend Contracts:** store `ReturnRequestBody` (`lines[].reasonId` max 200, `lines[].note` max 500, both optional), `OrderReturnService` (no check of the id), `OrderReturnView.Line.reasonId` (no note on the read), migration V100 (five ids)
- **Prerequisites:** Epic 09 (approved)
- **Status:** approved (autopilot, 2026-12-04, run 34)

## Objective
Each requested line can carry an optional reason (five provisional ids) and an optional note; the return list shows the reason label. Shared UI component, so both apps. Exclusions: a reason list route, a note on the read.

## Acceptance Criteria
- [x] The request body carries `reasonId` and `note` per line, omitted when blank; an unknown id or a note over 500 never leaves the client (`returns.test.js`).
- [x] The form shows a reason select and a note per line once its quantity is above 0; the return list shows the reason label (both apps' `OrderReturns.test.jsx`, axe clean).
- [x] Optional, not required: neither the store nor ADR-029 / the SAD asks for it (ASSUMPTION (needs user confirmation), `returns.js` header and ADR-034 D1).
- [x] Lint, check:deps, touched vitest files, build, `playwright --list` (web 138, Zalo 58).
- [x] No secrets; the note is never read back or stored.

## Implementation Steps
- [x] Read the store DTOs, the service and V100.
- [x] `RETURN_REASONS`, `returnReasonLabel`, per-line `requestReturn`, `reasonId` on the read, mock keeps `reasonId`.
- [x] `Returns.jsx` form and list; both apps' unit tests and e2e specs (select the reason).

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 34)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`): `returns.test.js`, `Returns.test.jsx`, both `OrderReturns.test.jsx`: 28 passed; `playwright test --list`: web 138, Zalo 58. e2e not run (host only). Full suite: not run (scoped per testing plan).
- **References Consulted:** store `ReturnRequestBody`, `OrderReturnService`, `OrderReturnView`, `V100__seed_return_reasons.sql`; ADR-029, ADR-034.
- **Changes:** `returns.js`, `mocks/returns.mock.js`, `index.js`, `Returns.jsx`, tests, both `e2e/returns.spec.js`.
- **Blockers/Decisions:** ASSUMPTION (needs user confirmation): picker optional. Reason labels PROVISIONAL (the store has no list route).
- **Next:** E12-T02.

### 2026-12-04 (Session 2, run 35): host e2e evidence
- **Verified (orchestrator, host):** FULL gate at `113341f`: vitest 1125/1125; scoped re-gate at `00178d6`: buyer-web e2e 12/12, Zalo e2e 24/24 (logs `logs/host-gate-market-full-113341f.log`, `logs/host-gate-market-scoped-00178d6.log`). The host e2e found two real bugs and one spec issue, fixed by the orchestrator: `113341f` (set-primary aria-label now starts with its visible text, `Đặt làm số chính: <name>`, axe label-content-name-mismatch; Zalo specs' `getByText('Tài khoản')` also matched the new "Tài khoản của tôi" menu item, so such locators are now `{ exact: true }`) and `00178d6` (`.order-returns__status--received` text now `--color-primary-strong`, axe color-contrast).
- **Next:** none for this task (approved).
