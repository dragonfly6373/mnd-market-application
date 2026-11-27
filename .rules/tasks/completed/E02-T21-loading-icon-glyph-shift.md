# E02-T21 Loading Icon Without a Glyph Shift (E02-T20 Follow-Up)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (verified 2026-11-27)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-010](../../adr/010-first-paint-app-shell.md) D4 (CLS 0); [ADR-001](../../adr/001-storefront-architecture.md) D12 (styling through tokens, no library), D14; [SAD](../../specs/02-1_SAD_Storefront.md) §11, §13
- **Backend Contracts:** none
- **Prerequisites:** E02-T20 (approved 2026-11-26, verified in `tasks/completed/`, commit `52b52e2`)
- **Status:** approved (2026-11-27)

## Objective
Make the returning-buyer "total CLS 0" assertion in `apps/buyer-web/e2e/first-paint.spec.js` reliable by removing the shift at its source, not by loosening the test (user decision 2026-11-26).

Found during E02-T17: on desktop the assertion fails about once in 15 runs. Each failure is one layout shift of 0.0000022. A text box of about 22×31 px at (629, 392), whose node is already removed when the shift is reported, becomes 28×29 at (626, 393). This matches the "Đang tải món…" spinner (`LoadingState` in `ui`, `.mdi-loading.mdi-spin.state__icon`). Its glyph is a `::before` text in the icon font; when the font arrives while the spinner is shown, the glyph is redrawn with other metrics. The icon box is already 1em square and the font already uses `font-display: block` (`packages/styles/src/fonts.scss`).

Candidate fixes, to be tested against the repeat run below:
- a spinner drawn in CSS (a bordered circle rotating, with tokens), with no font glyph;
- or a glyph layout that does not depend on the font's metrics.

Exclusions: no change to ADR-010 D4's meaning (CLS 0 stays exact), no preload that moves FCP (ADR-010 D5, median 616 ms), no library.

## Acceptance Criteria
- [x] `npx playwright test e2e/first-paint.spec.js -g "returning buyer" --project=desktop --repeat-each=50` in `apps/buyer-web` passes 50/50 (before: 2 failures in 30)
- [x] Every loading state in both apps still shows a spinner with its text and `role="status"`; reduced motion respected if the current spinner does so; axe clean
- [x] FCP stays within budget (`measure:fcp` median under 1,000 ms) and the inline shell CSS under the 8 kB cap
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass
- [x] No secret or personal data added

## Implementation Steps
- [x] Read `states.jsx`, `_states.scss`, `icons.scss`, `fonts.scss`, the first-paint spec, and SAD §11 and §13
- [x] Reproduce with the repeat run and log the shift sources (instrumentation not committed)
- [x] Implement the smallest fix and rerun the repeat run
- [x] Run the required gates; update SAD §11 or §13

## Session Notes & Progress Ledger
### 2026-11-26 (staged)
- **Verified:** created from the E02-T17 finding (user, 2026-11-26: "Follow-up task"). Measurements as in the objective, from `--repeat-each=5` (1 of 10 failed, desktop) and `--repeat-each=30` (2 of 30 failed, desktop).
- **Next:** activation when the user selects it.

### 2026-11-27 (Session 1)
- **Verified:** activated by the user ("E02-T21"). Prerequisite checked: `tasks/completed/E02-T20-home-category-row-shift.md` is `approved (2026-11-26)`. `git status` before activation: clean at `a8be4fd`. No gate run yet.
- **References Consulted:** RULES §5, §8; Epic 02; this brief.
- **Changes:** moved this brief from `tasks/backlog/` to `tasks/active/` (`git mv`); status `active`, branch `main`; Epic 02 link.
- **Blockers/Decisions:** none.
- **Next:** after the user approves the startup statement, read `states.jsx`, `_states.scss`, `icons.scss`, `fonts.scss` and the first-paint spec, then reproduce with the repeat run.

### 2026-11-27 (Session 1, checkpoint: ready for review)
- **Reproduced:** temporary logging in the returning-buyer CLS test, recording each shift's source rectangle, the `.state__icon` box at that moment, and `document.fonts.status`. With `--repeat-each=40` on desktop, **5 of 40 failed**. Every failure was one shift of 0.0000021769 whose rectangle (626, 393, 28×29) lay inside the spinner's box (626, 394, 28×28), 4 of 5 with the fonts still `loading`. Hypothesis confirmed: the `loading` glyph is redrawn with the icon font's metrics.
- **Fix:** `Spinner` in `@mnd-market/ui` (`Icon.jsx`; exported): a `<span class="spinner">`, `aria-hidden`, styled in `_states.scss` as a ring with no text (`0.125em` `currentcolor` border, right side transparent, `border-radius: 50%`, `spinner-rotate` 0.8 s). `LoadingState` uses it, keeping `state__icon` for size (1.75rem) and colour. Reduced motion stops it through the base rule, as before. Button spinners (Cart, Checkout, Discovery "Xem thêm", ClusterPicker, SignInPage) keep the glyph: they appear only after input, which CLS excludes.
- **Verified:**
  - **After the fix, same logging:** `--repeat-each=50` desktop: 50/50, no shift logged. Logging removed; the spec file is unchanged (`git diff` empty).
  - **Acceptance:** `npx playwright test e2e/first-paint.spec.js -g "returning buyer" --project=desktop --repeat-each=50` gave **100 passed** (the frame-box and CLS tests, 50 runs each); the same at phone-360 with `--repeat-each=25` gave 50 passed.
  - Unit: `states.test.jsx` 16/16 (new: the spinner has no glyph, no `.mdi`, `aria-hidden`, axe clean).
  - `measure:fcp`: median 656 ms (runs 660, 624, 656, 628, 660), then **624 ms** (660, 632, 620, 620, 624), within 1,000 ms. `index.html` unchanged at 8.26 kB (inline CSS under the 8 kB cap, as in E02-T14), so the first run's difference is noise. External CSS 26.66 kB (5.30 kB gzip).
  - Gates: `yarn lint` clean; `yarn test` 44 files, **380/380**; `yarn check:deps` "Dependency direction OK."; `yarn build` both apps; `yarn test:e2e` **58/58** web and **16/16** Zalo.
  - One earlier full gate run had **1 web failure**: `[phone-360] checkout.spec.js:46` ("guest → sign-in on 403 → …"). Its error was not captured. It did not reproduce: 3 more full web runs at 58/58, the checkout spec 5/5 at phone-360, that test 40/40 with `--repeat-each=20` at both widths, then the full gate at 58/58 and 16/16. Recorded as an unexplained intermittent failure, not as caused by this change.
  - Browser check at 360 px: `home-categories-loading.png` shows the ring above "Đang tải món…".
  - No secret or personal data added.
- **References Consulted:** ADR-010 D4, D5; SAD §13; `states.jsx`, `states.test.jsx`, `_states.scss`, `Icon.jsx`; `icons.scss` (`mdi-spin`), `_base.scss` (reduced motion), `fonts.scss`; `first-paint.spec.js`; `measure-fcp.js` output.
- **Changes:** `packages/ui/src/components/Icon.jsx` (`Spinner`), `states.jsx`, `states.test.jsx`, `index.js`, `styles/_states.scss`; SAD §13.
- **Blockers/Decisions:**
  - Button spinners are left on the glyph (see Fix).
  - The checkout failure above was not reproduced; if it recurs, capture the error context.
- **Next:** user review.

### 2026-11-27 (approved)
- **Verified:** approved by the user. Not committed yet.
- **Changes:** status `approved`; brief moved to `tasks/completed/`; Epic 02 and the storefront plan ticked; `adr/INDEX.md` ADR-010 status updated.
- **Next:** none for this task.
