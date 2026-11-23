# E01-T05 Buyer Web Shell

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D3, D6, D12, D14; [SAD](../../specs/02-1_SAD_Storefront.md) §3, §6, §11
- **Backend Contracts:** none
- **Prerequisites:** E01-T02, E01-T03, E01-T04
- **Status:** approved (2026-11-23)

## Objective
Create `apps/buyer-web`: Vite + React 18 (automatic JSX runtime), router with an empty home route and a not-found route, app layout (header, content, bottom navigation at phone width), `LoadingState`, `EmptyState`, `ErrorState` (by error `kind`), an accessible `ConfirmDialog` (focus trap, initial focus on the safe action, Escape = cancel) for ADR-001 D6, one style entry that `@use`s `packages/styles`, `QueryClientProvider` and `ApiClient` providers, and vendor chunk splitting (`react`, `zustand`, `@tanstack/react-query`). Excludes buyer features.

## Acceptance Criteria
- [x] `yarn workspace @mnd-market/buyer-web build` emits separate vendor and page chunks; sizes recorded in the ledger (the workspace is named `@mnd-market/buyer-web`, SAD §9.1)
- [x] `ConfirmDialog` tests: initial focus on the safe action, Escape and backdrop resolve as cancel, focus returns to the trigger
- [x] At 360 px width the shell has no horizontal scroll (browser check, screenshot recorded)
- [x] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [x] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [x] Read the cited ADR decisions and SAD sections
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-23 (Session 1)
- **Verified:** activated by the user (E01-T05 selected 2026-11-23). Prerequisites approved 2026-11-23: E01-T02 (`9e3cf27`), E01-T03 (`d070c09`), E01-T04 (`fdeb431`), briefs in `tasks/completed/`. Workspace: `main` at `9e3cf27`, uncommitted E01-T02 closing doc changes only.
- **References Consulted:** ADR-001 D3, D6, D12, D14; SAD §3, §5.4, §6, §9.1, §11; Epic 01.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Next:** startup statement, then wait for approval before editing.
- **Checkpoint (2026-11-23, implementation):**
  - **Hypothesis:** `apps/buyer-web` builds with vendor chunks split from lazily loaded page chunks, ships the MDI font from `packages/styles`, passes the dialog's focus and dismissal tests in jsdom, and has no horizontal scroll at 360 px in Chromium. Confirmed.
  - **Verified (Node 22.22.2, Yarn 1.22.22):**
    - `yarn lint`: passed, including the React Hooks rules.
    - `yarn test`: 12 files and 153 tests passed. That is 29 buyer-web, 69 shared-logic (5 new) and 10 styles (1 new), plus the existing files.
    - `yarn build`: styles, then buyer-web, passed.
    - `yarn test:e2e`: 10 Playwright tests passed in Chromium on the `phone-360` (360 × 740) and `desktop` projects. They check:
      - no horizontal scroll on `/` or an unknown path;
      - axe WCAG 2.1 A/AA with colour contrast;
      - the MDI font is loaded from `/assets/materialdesignicons-webfont-*.woff2`;
      - no request to another origin and no console errors;
      - the nav is at the bottom on a phone (links at least 44 px) and in the header on the desktop;
      - the skip link works.
  - **Build sizes (`vite build`, minified, gzip in brackets):**

    | Chunk | Size |
    |---|---|
    | `vendor-react` | 230.38 kB (74.83 kB) |
    | `vendor-data` | 27.40 kB (8.43 kB) |
    | `index` | 10.43 kB (4.29 kB) |
    | `states` (shared) | 3.84 kB (1.70 kB) |
    | `rolldown-runtime` | 0.59 kB |
    | `HomePage` | 0.54 kB |
    | `NotFoundPage` | 0.60 kB |
    | `use-page-title` | 0.21 kB |
    | CSS | 9.38 kB (2.83 kB) |
    | `index.html` | 0.97 kB |
    | MDI font (woff2) | 403.21 kB |

    The vendor chunks are `modulepreload`ed. FCP from a Lighthouse run is left for the phase gate (E01-T07, SAD §13).
  - **Screenshots:** Playwright writes `home.png` and `not-found.png` per project to `apps/buyer-web/test-results/` (gitignored). They are copied to the session scratchpad.
  - **Mutation checks:**
    - Each of these makes the dialog tests fail: removing Tab cycling; focusing the confirm button first; ignoring a backdrop click; not restoring focus; removing the answer-once guard; ignoring Escape on keydown. All were restored.
    - Browser checks: muted `#757575` fails axe colour contrast on `.state__description`; a 400 px header element fails the scroll check (56 px of overflow). Both were restored.
  - **Secrets:** no secret or key in `dist/`. The only `sk_` and `secret` strings are `api-client`'s refusal guards. The dev Zalo secret appears in no source, config or bundle file; `local.env.example` holds only the public app ID.
  - **References Consulted:**
    - ADR-001 D3, D6, D12, D13, D14;
    - SAD §2, §3, §5.4, §6, §9.1, §10, §11, §12, §13;
    - `mnd-admin-webapp`'s `vite.config.js`, `playwright.config.js`, `eslint.config.js`, `Dialog.jsx` and `testing/a11y.js`, as patterns.
  - **Changes:**
    - New `apps/buyer-web/`:
      - `package.json`, `index.html`, `vite.config.js`, `playwright.config.js`;
      - `src/main.jsx`;
      - `src/app/{App,AppLayout,RouteError,routes}.jsx`, `use-page-title.js`;
      - `src/pages/{HomePage,NotFoundPage}.jsx`;
      - `src/components/{Icon,states,ConfirmDialog}.jsx`;
      - `src/styles/{main,_layout}.scss`, `components/{_button,_states,_dialog}.scss`;
      - `src/test/{setup,a11y}.js`;
      - tests and `e2e/shell.spec.js`.
    - `packages/shared-logic`: `src/api/storefront-api.js` (`createStorefrontApiClient`, `StorefrontProvider`, `ApiClientProvider`, `useApiClient`, re-exported `ErrorKind` and `ApiRequestError`) and its test; `react-dom` dev dependency.
    - `packages/styles`:
      - new `--color-primary-strong` and `-hover` tokens;
      - `--color-text-muted` changed to `#6b6b6b` and `--color-warning` to `#975a00`;
      - base links use `--color-primary-strong`;
      - the new contrast test.
    - Root:
      - `vitest.config.js` (projects), `eslint.config.js` (React Hooks, e2e globals, ignores);
      - `package.json` (`test:e2e`, `eslint-plugin-react-hooks` 7.1.1), `.gitignore` (Playwright output);
      - SAD §2 (root scripts and the "`buyer-web` shell" subsection), §5.4 and §11.
  - **Versions (each released at least two weeks ago):**
    - react and react-dom 18.3.1, react-router 7.18.5, vite 8.3.5;
    - @testing-library/react 16.3.3, @testing-library/dom 10.4.2, @testing-library/user-event 14.6.8;
    - jsdom 31.0.0, axe-core 4.14.0, @playwright/test 1.65.1, sass 1.106.1.
  - **Blockers/Decisions:**
    - `@vitejs/plugin-react` is 6.2.1, not the 5.2.0 in the startup statement. 6.x targets Vite 8 directly, using its built-in Oxc JSX transform with no Babel, and its peer dependencies are optional.
    - The API-client context lives in `shared-logic`, not the app, because SAD §2 lets apps reach `api-client` only through `shared-logic`.
    - **For review:** the token contrast fixes change two palette values from the proposal (muted and warning) and add the `primary-strong` pair. They are recorded in SAD §11.
    - Mock wiring (`VITE_USE_MOCKS`) is deferred to the first E02 feature that has a mock.
  - **Next:** user review.

### 2026-11-23 (Session 1, close)
- **Verified:** user approved E01-T05 on 2026-11-23 after review of commit `7b8b809`, including the palette contrast changes (SAD §11), `@vitejs/plugin-react` 6.2.1, and the API-client provider in `shared-logic`.
- **Changes:** brief moved to `tasks/completed/`; Epic 01 checkbox ticked; ADR-001 implementation status updated.
- **Next:** user selects the next task (E01-T06 Zalo shell; E01-T07 needs E01-T06).
