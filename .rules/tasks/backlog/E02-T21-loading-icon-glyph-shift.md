# E02-T21 Loading Icon Without a Glyph Shift (E02-T20 Follow-Up)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** none
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-010](../../adr/010-first-paint-app-shell.md) D4 (CLS 0); [ADR-001](../../adr/001-storefront-architecture.md) D12 (styling through tokens, no library), D14; [SAD](../../specs/02-1_SAD_Storefront.md) §11, §13
- **Backend Contracts:** none
- **Prerequisites:** E02-T20 (approved 2026-11-26)
- **Status:** backlog

## Objective
Make the returning-buyer "total CLS 0" assertion in `apps/buyer-web/e2e/first-paint.spec.js` reliable by removing the shift at its source, not by loosening the test (user decision 2026-11-26).

Found during E02-T17: on desktop the assertion fails about once in 15 runs. Each failure is one layout shift of 0.0000022. A text box of about 22×31 px at (629, 392), whose node is already removed when the shift is reported, becomes 28×29 at (626, 393). This matches the "Đang tải món…" spinner (`LoadingState` in `ui`, `.mdi-loading.mdi-spin.state__icon`). Its glyph is a `::before` text in the icon font; when the font arrives while the spinner is shown, the glyph is redrawn with other metrics. The icon box is already 1em square and the font already uses `font-display: block` (`packages/styles/src/fonts.scss`).

Candidate fixes, to be tested against the repeat run below:
- a spinner drawn in CSS (a bordered circle rotating, with tokens), with no font glyph;
- or a glyph layout that does not depend on the font's metrics.

Exclusions: no change to ADR-010 D4's meaning (CLS 0 stays exact), no preload that moves FCP (ADR-010 D5, median 616 ms), no library.

## Acceptance Criteria
- [ ] `npx playwright test e2e/first-paint.spec.js -g "returning buyer" --project=desktop --repeat-each=50` in `apps/buyer-web` passes 50/50 (before: 2 failures in 30)
- [ ] Every loading state in both apps still shows a spinner with its text and `role="status"`; reduced motion respected if the current spinner does so; axe clean
- [ ] FCP stays within budget (`measure:fcp` median under 1,000 ms) and the inline shell CSS under the 8 kB cap
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass
- [ ] No secret or personal data added

## Implementation Steps
- [ ] Read `states.jsx`, `_states.scss`, `icons.scss`, `fonts.scss`, the first-paint spec, and SAD §11 and §13
- [ ] Reproduce with the repeat run and log the shift sources (instrumentation not committed)
- [ ] Implement the smallest fix and rerun the repeat run
- [ ] Run the required gates; update SAD §11 or §13

## Session Notes & Progress Ledger
### 2026-11-26 (staged)
- **Verified:** created from the E02-T17 finding (user, 2026-11-26: "Follow-up task"). Measurements as in the objective, from `--repeat-each=5` (1 of 10 failed, desktop) and `--repeat-each=30` (2 of 30 failed, desktop).
- **Next:** activation when the user selects it.
