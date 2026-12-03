# E09-T05 Align returns refusal copy with the final backend reason codes

## Metadata
- **Owner:** not assigned and autopilot agent (run 25)
- **Branch:** sandbox/main
- **Parent Epic:** [09-order-returns.md](09-order-returns.md) (archived; a late task added after the backend's final codes, 2026-12-04); master index [README](../README.md)
- **Specs & ADRs:** [ADR-029](../../adr/029-order-returns.md) D6 (copy by `reason`; this task replaces its provisional alias list and names; see the correction note in `INDEX.md`)
- **Backend Contracts:** backend note `/contracts/backend-notes/2026-12-04-order-returns-routes.md` (store-api `cd0bc301`); no MARKET-REQ
- **Prerequisites:** none open
- **Status:** approved (autopilot, 2026-12-04, run 25)

## Objective
`returnProblem` reads only the final reasons (`returnNotDelivered`, `returnWindowClosed`, `returnQuantityExceeded`, `returnAlreadyInspected`, `returnCanceled`, `returnNotActionable`, `returnNoLines`, `returnLineInvalid`, `returnQuantityInvalid`); the staff-side codes and unknown reasons keep the generic word; the mock sends the final codes.

## Acceptance Criteria
- [x] Each buyer-facing code maps to a Vietnamese problem (`returns.test.js`, `Returns.test.jsx`); the old provisional names and aliases are gone.
- [x] An unknown or staff-side reason, or none, falls back to the generic per-action word.
- [x] Lint, check:deps, the touched vitest files and the build pass.
- [x] No secrets or personal data; no price sent.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 25)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest (`--maxWorkers=2`) `returns.test.js`, `Returns.test.jsx`, `Orders.test.jsx` pass (19 + new file); `yarn build` OK; e2e: host only (the stubbed specs use the mock, which now sends the final codes; the closed-window 409 is unchanged). Full suite: not run (scoped per testing plan).
- **References Consulted:** the backend note's reason table; `returns.js`, `returns.mock.js`, `Returns.jsx`.
- **Changes:** `returns.js`, `returns.mock.js`, `returns.test.js`, `Returns.jsx` (new words `alreadyInspected`, `canceled`, `notActionable`), new `Returns.test.jsx`.
- **Blockers/Decisions:** the ADR-029 markers (D1, D3, D4, D6) are confirmed by user decision 2026-12-03 (H). The Vietnamese words for `returnCanceled` and `returnNotActionable` are the client's own wording (confirmed by user decision 2026-12-03 (H)).
- **Next:** none.

### 2026-12-04 (run 26)
- **Verified:** PASSED on host full gate at 5436ef1 (orchestrator, 2026-12-04): full gate at 8f88eca (lint, vitest 1038/1038, build, e2e) plus fix 5436ef1.
