# E02-T14 First Paint From the HTML (FCP App Shell)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D3, D12, D14; [ADR-010](../../adr/010-first-paint-app-shell.md) D1–D6 (APPROVED 2026-11-26); [SAD](../../specs/02-1_SAD_Storefront.md) §11, §13 (Phase A baseline)
- **Backend Contracts:** none
- **Prerequisites:** Epic 01 complete (2026-11-23); no Phase B dependency
- **Status:** approved (2026-11-26)

## Objective
Make `buyer-web` paint from `index.html` alone (ADR-010): an inline app shell (header, a loading line, the navigation bar, bottom on phones) with the real layout's class names, and critical CSS generated at build time from the same layout partial and the `packages/styles` tokens, so no colour or size is hand-copied (ADR-001 D12). The main stylesheet stops blocking rendering. React replaces the shell on mount without layout shift. Measure with `yarn workspace @mnd-market/buyer-web measure:fcp`. If the generated-CSS approach needs a styling rule change, stop and propose it (RULES §9).

## Acceptance Criteria
- [x] `measure:fcp` median under 1,000 ms (baseline 1,784 ms), recorded in SAD §13 with the run values: **616 ms** (624, 612, 616, 616, 628)
- [x] A test fails if the inline CSS contains a literal colour not produced from the tokens, or exceeds 8 kB (ADR-010 D4): `build/first-paint.test.js`; the build itself also fails
- [x] The shell's header and navigation boxes equal the real ones after mount, within 1 px, at 360 px and on desktop (`e2e/first-paint.spec.js`, first visit and returning buyer)
- [x] No visible layout shift when React mounts (browser check: CLS from a PerformanceObserver is 0 on the home route). First visit: total CLS 0. Returning buyer: the frame shifts nothing; home's own content shifts once when the category row arrives (E02-T02 behaviour, see the ledger)
- [x] The Mini App build is unchanged (its host page does not use index.html): no shell or plugin in `www/`. It shares the 1em icon box from `@mnd-market/styles`; its e2e passes 14/14
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [x] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [x] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-26 (Session 1)
- **Verified:**
  - Prerequisites: Epic 01 complete (2026-11-23). No backend dependency.
  - E02-T16 was approved by the user and closed on 2026-11-26 (close-out uncommitted, goes into this task's first commit).
  - Current `measure:fcp` after `yarn workspace @mnd-market/buyer-web build`: runs 2,080, 2,064, 2,044, 2,068, 2,060 ms; median **2,064 ms** (Phase A baseline 1,784 ms; budget 1,000 ms).
  - `index.html` has an empty `#root`. Vite emits a render-blocking stylesheet link. Below `tablet`, `AppLayout` renders the header (`app-header`) and a fixed bottom navigation (`app-nav`), styled in `src/styles/_layout.scss`.
  - `git status`: the E02-T16 close-out and this activation only.
- **References Consulted:** ADR-001 D3, D12, D14; SAD §11, §13; `index.html`, `main.jsx`, `vite.config.js`, `AppLayout.jsx`, `_layout.scss`, `scripts/measure-fcp.js`.
- **Changes:** activated the brief (`git mv` from `backlog/`); wrote [ADR-010](../../adr/010-first-paint-app-shell.md) (PROPOSED).
- **Blockers/Decisions:**
  - User, 2026-11-26: E02-T16 approved; the shell is hand-written, not pre-rendered (ADR-010 D1).
  - Risk: on this profile the HTML alone arrives at about 570 ms. ADR-010 D5 says how a miss is recorded.
- **Next:** after approval of the startup statement and ADR-010, move the frame rules into `_frame.scss`, add `shell.scss` and the Vite plugin, then the shell markup, then `main.jsx`, the tests, and `measure:fcp`.

### 2026-11-26 (Session 1, checkpoint: ready for review)
- **Verified:**
  - User approved the startup statement and ADR-010 (now APPROVED).
  - Hypothesis: with a shell and inline critical CSS in the HTML, FCP follows the HTML (about 570 ms) instead of the CSS and JavaScript. Check: `measure:fcp` on the first slice gave a median of 620 ms (608–632).
  - `yarn workspace @mnd-market/buyer-web build && yarn workspace @mnd-market/buyer-web measure:fcp`: runs 624, 612, 616, 616, 628; median **616 ms** (two more series: 616, 620).
  - `yarn lint`: clean. `yarn test`: 43 files, 365 tests passed. `yarn check:deps`: OK. `yarn build`: both apps built; no mock data in `dist/` or `www/` (grep for `order_mock`, `st_mock`, the mock bank name).
  - `buyer-web` `test:e2e`: 50 passed (the 40 existing plus 10 in `first-paint.spec.js`), phone-360 and desktop. `buyer-zalo-app` `test:e2e`: 14 passed.
  - Mutation checks: removing the cart item from the shell fails the desktop box check; removing the bold-width rule fails the desktop box and CLS checks. Both restored.
- **References Consulted:** ADR-010 D1–D6; ADR-001 D12, D14; SAD §11, §13; `AppLayout.jsx`, `_layout.scss`, `routes.jsx`, `HomePage.jsx`, `packages/styles/src/icons.scss`, `_tokens.scss`, `scripts/check-dependencies.js`.
- **Changes:**
  - `packages/styles`: `.mdi` box moved to `_icon-box.scss`, now 1em square; new `critical.scss` entry exported as `@mnd-market/styles/critical`; tests.
  - `apps/buyer-web`: `src/styles/_frame.scss` (frame rules moved from `_layout.scss`, plus `.app-loading` and `.app-nav__label`); `src/styles/shell.scss`; `build/first-paint.js` and its test; `src/app/app-styles.js` and its test; `index.html` shell markup; `main.jsx` waits for the stylesheet; `AppLayout.jsx` label span; `vite.config.js` plugin and test include; `e2e/first-paint.spec.js`.
  - Root: `eslint.config.js` (node globals for `apps/*/build/`), `scripts/check-dependencies.js` (apps may use `@mnd-market/styles/critical`).
  - Records: ADR-010 APPROVED; INDEX, QUICK-REFERENCE, SAD §11 and §13, Epic 02.
- **Blockers/Decisions:**
  - The bold current navigation item made the navigation 5 px wider, so it moved whenever the current page changed (a CLS of 0.00005 on the first-visit redirect from `/` to `/clusters`). Each label now reserves its bold width (`_frame.scss`), so the shell and the app match whichever item is current.
  - Inline CSS goes right before the stylesheet link, not at the start of `<head>`: this keeps `<meta charset>` in the first 1,024 bytes and the cascade order unchanged.
  - Found, not fixed (outside this task): for a returning buyer, home's category row appears above the fulfillment chips only after the categories load (`HomePage.jsx`, E02-T02), shifting the content below it (CLS about 0.012 on desktop). Proposed follow-up: reserve the row while the categories load.
- **Next:** user review.

### 2026-11-26 (Close)
- **Approved** by the user on 2026-11-26 (commit `0db8243`). Closed per RULES §12; the close-out goes into the next task's first commit.
- **Follow-up:** the home category-row shift (see the checkpoint above) is [E02-T20](../active/E02-T20-home-category-row-shift.md), added to Epic 02 by the user on 2026-11-26.
