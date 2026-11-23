# E02-T14 First Paint From the HTML (FCP App Shell)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D12, D14; [SAD](../../specs/02-1_SAD_Storefront.md) §11, §13 (Phase A baseline)
- **Backend Contracts:** none
- **Prerequisites:** Epic 01 complete; can run alongside any Phase B task
- **Status:** backlog

## Objective
Make `buyer-web` paint from `index.html` alone: an inline app-shell skeleton (header, a loading line, bottom navigation) and critical CSS generated at build time from the `packages/styles` tokens, so no colour or size is hand-copied (D12); React replaces the skeleton on mount without layout shift. Measure with `yarn workspace @mnd-market/buyer-web measure:fcp`. If the generated-CSS approach needs a styling rule change, stop and propose it (RULES §9).

## Acceptance Criteria
- [ ] `measure:fcp` median under 1,000 ms (baseline 1,784 ms), recorded in SAD §13 with the run values
- [ ] A test fails if the inline CSS contains a literal colour not produced from the tokens
- [ ] No visible layout shift when React mounts (browser check: CLS from a PerformanceObserver is 0 on the home route)
- [ ] The Mini App build is unchanged (its host page does not use index.html)
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [ ] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
