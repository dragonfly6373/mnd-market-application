# E01-T05 Buyer Web Shell

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D3, D6, D12, D14; [SAD](../../specs/02-1_SAD_Storefront.md) §3, §6, §11
- **Backend Contracts:** none
- **Prerequisites:** E01-T02, E01-T03, E01-T04
- **Status:** backlog

## Objective
Create `apps/buyer-web`: Vite + React 18 (automatic JSX runtime), router with an empty home route and a not-found route, app layout (header, content, bottom navigation at phone width), `LoadingState`, `EmptyState`, `ErrorState` (by error `kind`), an accessible `ConfirmDialog` (focus trap, initial focus on the safe action, Escape = cancel) for ADR-001 D6, one style entry that `@use`s `packages/styles`, `QueryClientProvider` and `ApiClient` providers, and vendor chunk splitting (`react`, `zustand`, `@tanstack/react-query`). Excludes buyer features.

## Acceptance Criteria
- [ ] `yarn workspace buyer-web build` emits separate vendor and page chunks; sizes recorded in the ledger
- [ ] `ConfirmDialog` tests: initial focus on the safe action, Escape and backdrop resolve as cancel, focus returns to the trigger
- [ ] At 360 px width the shell has no horizontal scroll (browser check, screenshot recorded)
- [ ] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [ ] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [ ] Read the cited ADR decisions and SAD sections
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
