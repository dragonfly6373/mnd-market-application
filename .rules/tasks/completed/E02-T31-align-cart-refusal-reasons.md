# E02-T31 Align cart and checkout refusals with the built `reason` codes

## Metadata
- **Owner:** not assigned, and Claude Code (autopilot run 2, 2026-12-01)
- **Branch:** sandbox/main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §6 rule 7, §9, §11 (error shape); [ADR-006](../../adr/006-checkout-client-flow.md) D8
- **Backend Contracts:** [backend ADR-069](../../backend-api/adr/069-cart-checkout-refusal-reason.md) D1–D5 (built by backend E07-T24; not deployed to mnd-dev); answers R21
- **Prerequisites:** E02-T04, E02-T06 (approved); backend ADR-069 accepted and E07-T24 built on the backend `sandbox/main`
- **Status:** approved (autopilot, 2026-12-01)

## Objective
Replace the provisional R21 handling in `shared-logic` with matching on the built `reason` codes. Delete the guest-token heuristic for sign-in, the stall-profile and cart reads that explained an unnamed `409`, and `StallNotOperatingError`. Keep one cart re-read: `incompleteTotals` carries no list (ADR-069 D5). Mocks send the reason. Excluded: live run on mnd-dev (E02-T08).

## Acceptance Criteria
- [x] Checkout maps every ADR-069 D3 reason to a problem, with no cart or stall read except `incompleteTotals`; unit tests (`checkout.test.js`, `carts.test.js`)
- [x] `totalChanged`, `providerChanged`, `attemptEnded` reset once and prepare again; a reasonless `409` is "cart changed" and is never guessed further
- [x] Cart add and quantity increase refusals are told by `stallNotOperating` only
- [x] Mock cart routes send the same `reason` values as the backend
- [x] Platform coverage: shared code, used by web and Mini App; UI unchanged (`Cart.jsx` already reads `isStallNotOperating`)
- [x] `yarn lint`, `yarn test` pass; `yarn check:deps`, `yarn build`, `yarn test:e2e` run at the end of the autopilot batch
- [x] No secrets or personal data added

## Implementation Steps
- [x] Read ADR-069, the SAD §6 rule 7, `checkout.js`, `carts.js`, `carts.mock.js` and their tests
- [x] Hypothesis: with a reason on every refusal, no extra read is needed except `incompleteTotals`; checked by the call lists in the tests
- [x] Implement mock, `carts.js`, `checkout.js`; update tests
- [x] Update SAD §6 rule 7, §9, §11 and the roadmap

## Session Notes & Progress Ledger
### 2026-12-01 (Session 1)
- **Verified:** `yarn vitest run --maxWorkers=2`: 55 files, 514 tests passed; `yarn lint` clean (MemAvailable 3.8 GiB).
- **References Consulted:** backend ADR-069, contract note `/contracts/backend-notes/2026-12-01-store-api-storefront-contracts.md`.
- **Changes:** `carts.js`, `checkout.js`, `index.js` (export removed), `carts.mock.js`, `errors.js` (comments), tests, SAD, roadmap.
- **Blockers/Decisions:** ASSUMPTION: the mock's "checkout not prepared" at completion uses `attemptEnded` (ADR-069 lists the reasons but not which route sends which). A reasonless `409` is shown as "cart changed" (an older backend build, such as the current mnd-dev).
- **Next:** E02-T32.
