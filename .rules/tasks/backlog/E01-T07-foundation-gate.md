# E01-T07 Foundation Gate

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D2, D14; [ADR-002](../../adr/002-shared-ui-package.md) D3; [SAD](../../specs/02-1_SAD_Storefront.md) §2, §13; [Plan](../../plans/storefront-plan.md) Phase A exit
- **Backend Contracts:** none
- **Prerequisites:** E01-T01 … E01-T06 approved
- **Status:** backlog

## Objective
Close Phase A: add an architecture test that enforces the SAD §2 dependency direction as amended by [ADR-002](../../adr/002-shared-ui-package.md) D3. Apps never import each other, and apps import neither `@mnd-market/api-client` nor `@tanstack/react-query` directly. `api-client` imports no other package, and `shared-logic` imports only `api-client`. `ui` imports only `shared-logic` (constants and helpers) and `styles` (Sass mixins), with no router. No package imports `zmp-sdk`, and only `ui` contains React DOM components, run every root gate, and record the bundle baseline for both apps. Fix only what the gate exposes.

## Acceptance Criteria
- [ ] The dependency-direction test fails on a deliberate bad import and passes on the real tree
- [ ] `yarn lint`, `yarn test`, `yarn build` pass at the root
- [ ] The ledger records `buyer-web` chunk sizes and the `buyer-zalo-app` package size
- [ ] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [ ] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [ ] Read the cited ADR decisions and SAD sections
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
