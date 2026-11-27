# E02-T20 Home Category Row Without Layout Shift (J2 Follow-Up)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (verified 2026-11-26; earlier Epic 02 tasks were committed on `main`)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D14 (performance budgets); [ADR-010](../../adr/010-first-paint-app-shell.md) D4 (CLS 0); [SAD](../../specs/02-1_SAD_Storefront.md) §4 J2, §13 ("First paint from the HTML")
- **Backend Contracts:** none new. The categories read is unchanged (backend E19-T04, provisional mock).
- **Prerequisites:** E02-T02 (approved 2026-11-23, verified in `tasks/completed/`), E02-T14 (approved 2026-11-26, verified in `tasks/completed/`, commit `0db8243`)
- **Status:** approved (2026-11-26)

## Objective
Remove the layout shift on home for a returning buyer. Today the category row ("Danh mục món") is rendered only once the cluster's categories have loaded (`HomePage.jsx` in both apps, `discovery.categories.items.length > 0`). When it appears it pushes the fulfillment chips and the listings down. E02-T14 measured a CLS of about 0.012 on desktop (`e2e/first-paint.spec.js`, "a returning buyer", recorded as an annotation).

Reserve the row's space while the categories are loading, in both apps:
- expose the loading state from `useHomeDiscovery` (`categories.isPending` is already read there, line 51);
- keep the row's height while loading, for example the "Tất cả" chip alone, or a placeholder of the chip row's height;
- hide it only when the cluster has no categories.

Exclusions: no change to the categories request, the slot default chip, or the URL parameters. A cluster with no categories may still collapse the reserved row once, which is rare; record what is measured.

## Acceptance Criteria
- [x] Returning buyer on home, at 360 px and on desktop: total CLS 0. `e2e/first-paint.spec.js` asserts it instead of the annotation
- [x] While the categories load, the row keeps its height and offers no control that does nothing (unit test in `ui` or the app)
- [x] A cluster with no categories shows no category row (unit test); a failed categories read behaves as today
- [x] Mini App home has the same behaviour; its e2e passes
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass; axe clean on home
- [x] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [x] Read SAD §4 J2, `use-home-discovery.js`, `CategoryChips` and `ChipGroup` in `ui`, both `HomePage.jsx`, and the first-paint spec
- [x] State a local hypothesis and a discriminating check (the CLS from the returning-buyer test)
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; update SAD §4 J2 and §13

## Session Notes & Progress Ledger
### 2026-11-26 (staged)
- **Verified:** created from the E02-T14 finding (user, 2026-11-26: "Add home category row fix to Epic02 as follow-up task"). Layout-shift sources on desktop: `.chip-group` (fulfillment) moved from y 238 to 302 and `.state--loading` from 298 to 362, at about 82 ms, when the category row appeared.
- **Next:** activation when the user selects it.

### 2026-11-26 (Session 1)
- **Verified:** activated by the user. Prerequisites checked: `tasks/completed/E02-T02-home-discovery.md` and `tasks/completed/E02-T14-fcp-app-shell.md` both have the status `approved`; ADR-010 is `APPROVED (2026-11-26)` in `adr/INDEX.md`. `git status` before activation: E02-T14 close-out, the stale Epic 01 brief deletions, and the edits to `adr/INDEX.md`, `plans/storefront-plan.md` and the epic uncommitted; the user asked for them to go into this task's first commit. No gate run yet.
- **References Consulted:** RULES §5, §8; `tasks/README.md`; Epic 02; this brief.
- **Changes:** moved this brief from `tasks/backlog/` to `tasks/active/`; status `active`, branch `main`; links fixed in Epic 02 and in the E02-T14 brief's follow-up line.
- **Blockers/Decisions:** none. Backend E19-T04 is not built; the categories stay on the provisional mock in `@mnd-market/shared-logic/mocks`.
- **Next:** after the user approves the startup statement, read SAD §4 J2 and §13, `use-home-discovery.js`, `CategoryChips` and `ChipGroup`, both `HomePage.jsx`, and `apps/buyer-web/e2e/first-paint.spec.js`.

### 2026-11-26 (Session 1, checkpoint: ready for review)
- **Hypothesis:** the returning-buyer shift comes only from the category row appearing; keeping the row's height while the categories load makes total CLS 0. **Baseline** (`npx playwright test e2e/first-paint.spec.js -g "returning buyer"` in `apps/buyer-web`): 0.0000 at 360 px, **0.0125** on desktop. With the row reserved, 0 on both. **Discriminating run:** with `isLoading={false}` forced in the web `HomePage.jsx`, the new assertions failed (desktop CLS 0.012486…; the held-categories test found 0 placeholders at both widths). Restored, they pass.
- **Verified:**
  - `yarn lint`: pass. `yarn test`: 43 files, **367/367** pass. `yarn check:deps`: "Dependency direction OK." `yarn build`: both apps built; `dist/index.html` 8.26 kB (2.96 kB gzip), unchanged by this task.
  - `yarn test:e2e`: **52/52** web (phone-360 and desktop), **15/15** Zalo (phone-360). Of these, `first-paint.spec.js` now asserts total CLS 0 for a returning buyer (no annotation); the new "keeps its height" test in both apps' `discovery.spec.js` holds `/api/categories`, checks 3 outlines, no `Danh mục món` group, `aria-hidden`, no button, then the same row height and fulfillment-chip `y` after release, and axe clean.
  - Unit: `Discovery.test.jsx` (loading outlines with no control, axe clean; no row without categories); web `HomePage.test.jsx` (placeholders and no listings call while held; an empty category list leaves no row and lists all). The failed-read test is unchanged and passes: the row is gone after the failure, as before.
  - Browser check at 360 px: screenshot of the loading state (`home-categories-loading.png`, Playwright output): three empty outlines at chip height, fulfillment chips below. Zalo checked in the emulated host only; no real device.
  - Secret scan of the code diff: no match. No personal data added.
- **References Consulted:** SAD §4 J2, §13; ADR-010 D4; `use-home-discovery.js`; `useCategories` (`listings.js`); `Discovery.jsx` and `_discovery.scss` in `ui`; both `HomePage.jsx` and their tests; `first-paint.spec.js`; both `discovery.spec.js`.
- **Changes:**
  - `packages/shared-logic/src/listings/use-home-discovery.js`: `categories.isLoading` (TanStack `isLoading`, not `isPending`, so a query without a channel does not show the outlines forever).
  - `packages/ui/src/components/Discovery.jsx`: `CategoryChips` takes `isLoading`. While loading it renders three `.chip.chip--placeholder` spans in an `aria-hidden` `.chip-group--scroll`; without categories it renders nothing (the emptiness check moved here from both pages). `_discovery.scss`: `.chip--placeholder` (5rem wide, transparent; the chip's own border and min-height, so the same height).
  - `apps/buyer-web` and `apps/buyer-zalo-app` `HomePage.jsx`: always render `CategoryChips` with `isLoading`.
  - Tests: as listed above. `first-paint.spec.js`: `frameOnly` and the annotation removed.
  - SAD §4 J2 and §13 updated.
- **Blockers/Decisions:** the reserved row still collapses once for a cluster with no categories or a failed read. Not measured, because the mock has no such cluster. This is rare, and it is what the brief allows. No ADR: this is a local implementation of ADR-010 D4.
- **Next:** user review. On approval: status `approved`, move to `tasks/completed/`, tick Epic 02, and record in `adr/INDEX.md` that ADR-010 D4 holds for a returning buyer too.

### 2026-11-26 (approved)
- **Verified:** committed as `52b52e2` (local, not pushed), at the user's request; approved by the user the same day.
- **Changes:** status `approved`; brief moved to `tasks/completed/`; Epic 02 ticked; storefront plan ticked; `adr/INDEX.md` ADR-010 status updated; link fixed in the E02-T14 brief's follow-up line.
- **Next:** none for this task. The next Epic 02 task is the user's choice.
