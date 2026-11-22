# E01-T02 Styles Package

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D12; [SAD](../../specs/02-1_SAD_Storefront.md) §11
- **Backend Contracts:** none
- **Prerequisites:** E01-T01
- **Status:** backlog

## Objective
Create `packages/styles`: `_tokens.scss` (CSS custom properties for the SAD §11 palette, type, spacing, radii, shadows, layers, motion; Sass breakpoint variables), `_mixins.scss` (flex, responsive grid, media queries via breakpoints), `_base.scss` (reset, typography, `:focus-visible`, reduced motion), `fonts.scss` (`@font-face` for the vendored MDI font), `icons.scss` (`.mdi` base plus one class per name in `$used`; unknown names fail the build), and `index.scss` forwarding them. MDI font files and licence are vendored into `packages/styles/fonts/`. Sass modules only. Excludes component styles.

## Acceptance Criteria
- [ ] Compiling `index.scss` with Dart Sass produces no errors or deprecation warnings, and no `@import` exists
- [ ] A test compiles `icons.scss` with an unknown icon name and asserts the build fails
- [ ] No external URL appears in the compiled CSS; the font loads from the package
- [ ] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [ ] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [ ] Read the cited ADR decisions and SAD sections
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
