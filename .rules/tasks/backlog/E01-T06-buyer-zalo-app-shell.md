# E01-T06 Buyer Zalo App Shell

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D3, D6, D12, D13, D14; [SAD](../../specs/02-1_SAD_Storefront.md) §3
- **Backend Contracts:** none
- **Prerequisites:** E01-T02, E01-T03, E01-T04
- **Status:** backlog

## Objective
Create `apps/buyer-zalo-app` with the ZMP CLI and `zmp-sdk`: router with an empty home route, layout, the same loading/empty/error states and `ConfirmDialog` behaviour as the web shell (platform components, shared logic from packages), one style entry that `@use`s `packages/styles`, and the public Zalo app ID in config. The secret key is never added to any file in this app. Excludes sign-in and buyer features.

## Acceptance Criteria
- [ ] The app builds with the ZMP CLI and opens in the Zalo simulator or on a device with the empty home screen
- [ ] The built package is under 3 MB; the size is recorded in the ledger
- [ ] A search of the app source and build output finds no Zalo secret key
- [ ] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [ ] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [ ] Read the cited ADR decisions and SAD sections
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
