# E02-T08 Phase 1 Acceptance Gate

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D1, D6, D14; [ADR-003](../../adr/003-backend-storefront-contracts.md); [Plan](../../plans/storefront-plan.md) §4 Phase B exit
- **Backend Contracts:** Backend E19-T02, E19-T04, E07-T18, E07-T19, E07-T20, E08-T15, E06-T13 built; storefront key per environment; R6 Mini App origin configured; R8 (stall products) and R9 (storefront key header) answered and applied; the OIDC issuer and client ID per environment, with self-registration on (ADR-004)
- **Prerequisites:** E02-T13, E02-T01..T07, E02-T14
- **Status:** backlog

## Objective
Close Phase B: run J1–J6 on the web and J1–J4 in the Mini App against the real backend with mocks off; verify the D6 dialog; measure the D14 budgets (FCP with `measure:fcp`, the Zalo package size, and cold start on a real device with the user); confirm the Mini App `Origin` on a device and close or amend R6. Fix only what the gate exposes; a budget that still fails is recorded with a follow-up task.

## Acceptance Criteria
- [ ] Each journey step passes against the real backend, recorded with environment and backend versions
- [ ] D14 measurements recorded in SAD §13; any failing budget has a follow-up task
- [ ] R6 outcome recorded in `tasks/README.md` and ADR INDEX
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [ ] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-27 (activation check, not activated)
- **Verified:** local prerequisites E02-T01..T07, E02-T13, E02-T14 approved. Backend: E19-T02, E19-T04, E07-T20, E07-T21, E03-T13, E06-T13, E08-T06-B, E02-T24, E02-T27, E10-T04-B completed; **E07-T18, E07-T19, E08-T15 not started; E07-T22, E08-T17 in backlog**; E02-T25 not started.
- **Blockers/Decisions:** J4–J6 cannot run against the real backend, so this gate was not activated (RULES §8). The user chose to add E02-T22 (align J1–J3 with E19-T02 and E19-T04) meanwhile. This gate also carries the real-Zalo-client checks: R6 `Origin`, `<dialog>` in the webview, and the stall photo host (E02-T18).
- **Next:** recheck the backend tasks above before activating.

### 2026-11-27 (backend recheck, not activated)
- **Verified:** backend `tasks/` and `adr/INDEX.md` read. Since the last check, E07-T18 (approved 2026-11-27), E08-T18, E19-T14, E19-T15, E19-T16 and E03-T14 are complete. **E07-T19 active (awaiting startup approval); E07-T22, E08-T17 in backlog; E08-T15, E02-T25 not started.** R18 answered (backend ADR-067), R19 answered (backend ADR-066); R20 still unprocessed in the backend's `input/`.
- **Blockers/Decisions:** J4–J6 still cannot run against the real backend: stall cart rules (E07-T19), the cart fulfillment details (E07-T22, E08-T17) and the payment instructions route (E08-T15) are not built. ADR-067 D1 shows drift that this gate would hit on J3: `todayHours` arrives as `"HH:mm:ss"`, which `toStallProfile()` drops. A follow-up alignment task was proposed to the user (Epic 02 notes, 2026-11-27).
- **Next:** recheck E07-T19, E07-T22, E08-T15 and E08-T17 before activating.

### 2026-11-27 (backend recheck 2, not activated)
- **Verified:** backend `tasks/`, `adr/INDEX.md` and git log (to `da8ca38`) read. **E07-T19 complete** (approved 2026-11-27, `3cf917e`) and **E07-T22 complete** (approved 2026-11-27, `71b8882`). **E08-T17 activated in the backend during this check** (brief in `active/`, uncommitted OMS changes, not built); **E08-T15 and E02-T25 not started** (E02-T25 has no brief). R20 still unprocessed in the backend's `input/`; no backend ADR after ADR-067.
- **References Consulted:** backend `tasks/completed/E07-T19-stall-cart-rules.md`, `E07-T22-stall-cart-fulfillment-details.md`, `tasks/08-orders.md`, `tasks/README.md`; Cart SAD §12, §15; ADR-058 D1, D2, D7; backend code `CartStallRules.java`, `CartCheckoutService.java`, `ApiErrorCode.java`; ours `packages/shared-logic/src/checkout/checkout.js`, `carts/carts.js`, `packages/api-client/src/errors.js`.
- **Blockers/Decisions:** J5 pickup still fails at order creation until E08-T17 is built; J6 has no route without E08-T15; the Mini App sign-in has no route without E02-T25. **New drift:** the built cart sends its refusals as `403 VALIDATION_ERROR` or `409 DOMAIN_CONFLICT`, with the reason only in the message and the log, so our `hasCode('signInRequired' | 'stallNotOperating' | 'fulfillmentModeUnavailable')` never matches: a guest checkout would show a generic failure, and a closed stall or withdrawn mode would reset, prepare again, then show "cart changed". R21 (`MARKET-REQ-2026-11-27-cart-refusal-reason-codes.md`) asks for an additive `reason` on the error entry. The interim client fallback (a `403` at stall checkout → sign in; re-read the cart after a `409`) is fixed in this gate or in its own task, as the user chooses.
- **Next:** recheck E08-T17, E08-T15, E02-T25, R20 and R21 before activating.
