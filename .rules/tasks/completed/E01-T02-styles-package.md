# E01-T02 Styles Package

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D12; [SAD](../../specs/02-1_SAD_Storefront.md) §11
- **Backend Contracts:** none
- **Prerequisites:** E01-T01
- **Status:** approved (2026-11-23)

## Objective
Create `packages/styles`: `_tokens.scss` (CSS custom properties for the SAD §11 palette, type, spacing, radii, shadows, layers, motion; Sass breakpoint variables), `_mixins.scss` (flex, responsive grid, media queries via breakpoints), `_base.scss` (reset, typography, `:focus-visible`, reduced motion), `fonts.scss` (`@font-face` for the vendored MDI font), `icons.scss` (`.mdi` base plus one class per name in `$used`; unknown names fail the build), and `index.scss` forwarding them. MDI font files and licence are vendored into `packages/styles/fonts/`. Sass modules only. Excludes component styles.

## Acceptance Criteria
- [x] Compiling `index.scss` with Dart Sass produces no errors or deprecation warnings, and no `@import` exists
- [x] A test compiles `icons.scss` with an unknown icon name and asserts the build fails
- [x] No external URL appears in the compiled CSS; the font loads from the package
- [x] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [x] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [x] Read the cited ADR decisions and SAD sections
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-23 (Session 1)
- **Verified:** activated by the user (E01-T02 selected 2026-11-23). Prerequisite E01-T01 approved 2026-11-23 (`tasks/completed/E01-T01-workspace-root.md`). Workspace: `main` at `fdeb431`, uncommitted E01-T04 closing doc changes only.
- **References Consulted:** ADR-001 D12, D14; SAD §11; Epic 01.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Next:** startup statement, then wait for approval before editing.

### 2026-11-23 (Session 1, implementation)
- **Hypothesis:** the package compiles with Dart Sass with no errors, warnings, or deprecations, an unknown icon fails the build, and the compiled CSS loads nothing from another origin. Confirmed after one fix (below).
- **Verified (Node v22.22.2, Yarn 1.22.22, Sass 1.106.1):**
  - `@mdi/font@7.4.47` tarball from the npm registry: sha1 `2ae522867da3a5c88b738d54b403eb91471903af` and sha512 `43MtGpd5…/IQWw==` match the registry metadata. Its `woff2` and `LICENSE` are byte-identical to the `mnd-admin-webapp` copies, and all 7,447 name→codepoint pairs in the admin's `vendor/mdi-icons.scss` match upstream `scss/_variables.scss`.
  - `yarn test packages/styles` → 9/9: full compile with every active deprecation fatal and no warnings; no `@import` in any `.scss`; no `http(s)://` or `//` URL in the CSS and a real `wOF2` font file; every `$used` icon emitted with its codepoint and nothing else; an unknown icon fails the build; `:root` emitted once; `mixins` and `breakpoints` emit nothing alone; `from`/`below` media queries and an unknown breakpoint error; resolution through the package `exports` (`pkg:` importer) for the entry and for component imports; focus ring and reduced motion present.
  - Mutation check: disabling the unknown-icon guard made 1 test fail; restored, 9/9.
  - `yarn lint` → pass. `yarn test` → 8 files, 116/116. `yarn build` → `@mnd-market/styles` builds `dist/index.css` (4,911 bytes compressed) with `--fatal-deprecation=1.106.1`; the other packages are skipped.
- **References Consulted:** ADR-001 D12, D14; SAD §11; `mnd-admin-webapp/src/styles/{fonts,icons}.scss`.
- **Changes:** `packages/styles/` (`package.json` with `.`, `./mixins`, `./breakpoints` exports and a `build` script; `src/_tokens.scss`, `_breakpoints.scss`, `_mixins.scss`, `_base.scss`, `fonts.scss`, `icons.scss`, `index.scss`, `vendor/mdi-icons.scss`, `fonts/mdi/{materialdesignicons-webfont.woff2,LICENSE}`, `styles.test.js`); `yarn.lock` (sass 1.106.1); `.gitattributes` (fonts binary; whitespace checks off for vendored `fonts/` and `vendor/`, since the upstream LICENSE uses CRLF); SAD §11 records the conventions.
- **Blockers/Decisions:**
  - Fix: the first layout had breakpoints inside `_tokens.scss`, so `@use "mixins"` re-emitted the whole `:root` block in every component stylesheet; a test caught it, and breakpoints moved to `_breakpoints.scss`.
  - Text uses the system font stack from the proposal (no Inter download), for the first-paint budget.
  - The font file keeps all glyphs (403 KB); only the CSS is cut down to the used icons. Cutting the font to the used glyphs is a possible follow-up if E01-T07 finds the Mini App budget tight.
  - Added tokens the proposal lacked (state colours, focus colour, overlay, layers, motion, touch target) so components never need literals.
  - The `@font-face` URL is relative to `fonts.scss`; E01-T05 and E01-T06 confirm that each bundler rewrites it and ships the font.
- **Next:** local commit (with the E01-T04 closing doc changes), then user review.

### 2026-11-23 (Session 1, close)
- **Verified:** user approved E01-T02 on 2026-11-23 after review of commit `9e3cf27`.
- **Changes:** brief moved to `tasks/completed/`; Epic 01 checkbox ticked; ADR-001 implementation status updated.
- **Next:** user selects the next task (E01-T05 or E01-T06; both prerequisites are now met).
