# E01-T06 Buyer Zalo App Shell

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D3, D6, D12, D13, D14; [ADR-002](../../adr/002-shared-ui-package.md) D1–D5; [SAD](../../specs/02-1_SAD_Storefront.md) §2, §3, §11
- **Backend Contracts:** none
- **Prerequisites:** E01-T02, E01-T03, E01-T04
- **Status:** approved (2026-11-23)

## Objective
Create `apps/buyer-zalo-app` with the ZMP CLI and `zmp-sdk`: router with an empty home route, layout, the same loading/empty/error states and `ConfirmDialog` behaviour as the web shell (platform components, shared logic from packages), one style entry that `@use`s `packages/styles`, and the public Zalo app ID in config. The secret key is never added to any file in this app. Excludes sign-in and buyer features.

## Acceptance Criteria
- [ ] The app builds with the ZMP CLI and opens in the Zalo simulator or on a device with the empty home screen. **Partly verified:**
  - Done: the ZMP CLI build path (`zmp-cli-core` `buildApp`) builds `www/`, and the build opens with the empty home screen in an emulated Zalo host at 360 px.
  - Open: the real simulator or device check needs the user's `zmp login` and `deploy:dev`.
- [x] The built package is under 3 MB; the size is recorded in the ledger
- [x] A search of the app source and build output finds no Zalo secret key
- [x] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [x] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [x] Read the cited ADR decisions and SAD sections
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-23 (Session 1)
- **Verified:**
  - Activated by the user (E01-T06 selected 2026-11-23).
  - Prerequisites were approved 2026-11-23: E01-T02 (`9e3cf27`), E01-T03 (`d070c09`) and E01-T04 (`fdeb431`). E01-T05 (`7b8b809`) is the web shell this task mirrors.
  - Workspace: `main` at `7b8b809`. The only uncommitted changes are the E01-T05 closing docs.
- **References Consulted:**
  - ADR-001 D3, D6, D12, D13, D14; SAD §2, §3, §5.4, §11, §12, §13; Epic 01.
  - npm tarballs, read without running them: `zmp-cli` 4.0.7, `zmp-cli-core` 1.1.8, `zmp-vite-plugin` 1.1.6, `zmp-ui` 1.11.14 (router source only) and `zmp-sdk` 2.53.4.
- **Findings:**
  - `zmp build` and `zmp deploy` call `zmp-cli-core` `buildApp`. For Vite 3 and later, that just runs `vite.build({ root, mode })` with the project's `vite.config.js`.
  - `buildApp` loads Vite from `<app>/node_modules/vite`, which Yarn 1 hoisting does not create.
  - `zmp-vite-plugin` sets `base: './'`, `outDir: www`, an ES2015 target and `[name].[hash].module.js` file names. It writes `www/app-config.json` with `listCSS`, `listSyncJS` and `listAsyncJS`. Its peer range is Vite 4 and 5.
  - The CLI keeps `APP_ID` and, after `zmp login`, the `ZMP_TOKEN` credential in `<app>/.env`.
  - `zmp-ui`'s router uses the basename `/zapps/${window.APP_ID}` in production and in the `env=TESTING`, `TESTING_LOCAL` and `DEVELOPMENT` Zalo environments.
  - `zmp-sdk` is MIT-licensed. Its `nativeStorage` throws outside Zalo.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Next:** startup statement, then wait for approval before editing.
- **Decision (2026-11-23):** the user chose a shared `packages/ui` over copying the E01-T05 components. [ADR-002](../../adr/002-shared-ui-package.md) is written as PROPOSED, with the SAD §2 and §11 changes marked "ADR-002, proposed". Implementation waits for approval of ADR-002 and of this startup statement.
- **Approved (2026-11-23):** the user approved ADR-002 and the startup statement. Next: create `packages/ui` and move the E01-T05 components into it.
- **Checkpoint (2026-11-23, implementation):**
  - **Hypothesis:** `apps/buyer-zalo-app` builds through the ZMP toolchain on Vite 8 into a `www/` whose `app-config.json` loads the app under `/zapps/<APP_ID>/`, at 360 px with no horizontal scroll, with the shared components from `packages/ui` and no secret. Confirmed, except the real Zalo client check.
  - **Slice 1, `packages/ui` (ADR-002):**
    - `Icon`, the states and `ConfirmDialog`, with their tests, moved from `apps/buyer-web` with `git mv`, and so did `_button`, `_states`, `_dialog` and the axe helper (now `@mnd-market/ui/testing`).
    - New `styles.test.js` compiles `@mnd-market/ui/styles` after `@mnd-market/styles` through the packages' `sass` exports. Mutation checks: a literal `#fff` fails it, and so does a `:root` block.
    - Found and fixed: two modules both named `styles` collide in Sass, so apps use `@use "@mnd-market/ui/styles" as ui-styles;`.
    - buyer-web after the move: 3 unit tests and 10/10 e2e tests pass, and the build is byte-identical in size (CSS 9.38 kB, JS chunks unchanged).
  - **Slice 2, `apps/buyer-zalo-app`:**
    - **ZMP build path.** A scratchpad script called `zmp-cli-core` 1.1.8 `buildApp`, exactly as `zmp build` and `zmp deploy` do, but without the CLI's login and version lookup. It built `www/` with the app-local Vite 8.3.5: "buildApp ok", with the same hashes as `vite build`.
    - **`nohoist` is needed.** With `apps/buyer-zalo-app/node_modules/vite` hidden, `buildApp` fails with `msg.please-install-vite ... ENOENT ... node_modules/vite/package.json`. `scripts/run-workspaces.js` now reads Yarn's object-form `workspaces`, with a new test.
    - **`zmp-vite-plugin` 1.1.6 works on Vite 8.** `www/app-config.json` has `listCSS` [1], `listSyncJS` [the entry] and `listAsyncJS` [5 preloads]. The output is lowered to ES2015: no `?.`, `??`, `async` or `**` in any chunk; the only `async ` is an attribute name inside a React DOM string.
    - **`zmp-sdk` cost.** `vendor-zalo` is 111.87 kB (30.83 kB gzip). Deep-importing only `nativeStorage` saves 0.3 kB gzip, so the public `zmp-sdk/apis` entry stays.
    - **`zmp-sdk` on other origins.** Importing it on a non-Zalo, non-localhost origin raises an unhandled rejection (`{log: [], name: ''}`) from `getAppInfo`. This was found by the e2e console check and traced through `appEnv`, where `isMp` means `h5.zdn.vn` under `/zapps` and `isMpWeb` means `localhost`. A storage-probe mutation showed the probe is not the cause. The emulated host therefore runs on `localhost`; this is recorded in SAD §2.
  - **Verified (Node 22.22.2, Yarn 1.22.22):**
    - `yarn lint`: passed. Generated `www/` is now ignored.
    - `yarn test`: 16 files and 171 tests passed, in four projects: node 127, ui 28, buyer-web 3, buyer-zalo-app 13.
    - `yarn build`: styles, then buyer-web, then buyer-zalo-app, passed.
    - `yarn test:e2e`: buyer-web 10/10 and buyer-zalo-app 4/4 passed. The Zalo run, at `phone-360`, with the emulated host on `/zapps/test-app/` loading the files from `app-config.json`, checks:
      - both routes with no horizontal scroll and axe with colour contrast;
      - navigation inside the basename;
      - the nav pinned to the bottom;
      - the MDI font loaded;
      - no request to another origin and no console or page errors.
    - Basename mutation: `basename: ''` fails 2 of the 4 Zalo tests.
  - **Package size (budget under 3 MB):** `www/` is 811,543 bytes (524,312 zipped).

    | File | Size (gzip) |
    |---|---|
    | `vendor-react` | 237.93 kB (76.80 kB) |
    | `vendor-zalo` | 111.87 kB (30.83 kB) |
    | `vendor-data` | 31.78 kB (9.82 kB) |
    | `index` | 11.40 kB (4.53 kB) |
    | `states` | 3.98 kB |
    | pages | 0.50 and 0.54 kB |
    | CSS | 8.16 kB (2.62 kB) |
    | MDI font | 403.21 kB |

    Cold start on a device is left for the E01-T07 phase gate with the user.
  - **Screenshots:** `home.png` and `not-found.png` in `apps/buyer-zalo-app/test-results/` (gitignored), copied to the session scratchpad.
  - **Secrets:**
    - Neither secret-candidate token from the input appears in any tracked or untracked source file, in `www/` or in `dist/`.
    - `www/` contains no `ZMP_TOKEN` and no app ID.
    - `apps/buyer-zalo-app/.env` does not exist and is gitignored (`git check-ignore`). `.env.example` holds only the public `APP_ID`.
  - **Changes:**
    - New `packages/ui`: `package.json`, `vitest.config.js`, `src/index.js`, the components with their tests, `styles/{index,_button,_states,_dialog}.scss` with `styles.test.js`, and `testing/{a11y,setup}.js`.
    - buyer-web imports from `@mnd-market/ui`, and its style entry uses `ui-styles`.
    - New `apps/buyer-zalo-app`:
      - `package.json`, `app-config.json`, `.env.example`, `index.html`, `vite.config.js`, `playwright.config.js`;
      - `src/main.jsx`, `src/app/{App,AppLayout,RouteError,routes}.jsx`, `src/pages/{HomePage,NotFoundPage}.jsx`;
      - `src/platform/zalo.js` with its test, `src/styles/{main,_layout}.scss`, `src/test/setup.js`, `src/app/App.test.jsx`;
      - `e2e/{global-setup,zalo-host,shell.spec}.js`.
    - Root:
      - `package.json` (`workspaces` object form with `nohoist`);
      - `scripts/local-env.js` with its test (shared `local.env` loader, now also used by buyer-web), and `scripts/run-workspaces.js` with its test;
      - `vitest.config.js` (the `ui` project, `ui` excluded from `node`);
      - `eslint.config.js` (ignores `**/www/`), `.gitignore` (`.env`, `www/`).
    - Docs:
      - ADR-002 (approved), INDEX, QUICK-REFERENCE;
      - SAD §2 (layout, dependency table, root scripts, the buyer-web subsection, and new subsections for `@mnd-market/ui` and the `buyer-zalo-app` shell) and §11;
      - an Epic 01 note, and the E01-T07 brief objective aligned with ADR-002 D3.
  - **Versions (each released at least two weeks ago):**
    - `zmp-sdk` 2.53.4 (2026-11-04), `zmp-cli` 4.0.7 (2026-11-09, which brings `zmp-cli-core` 1.1.8), `zmp-vite-plugin` 1.1.6;
    - otherwise the same as buyer-web.
  - **Blockers/Decisions:**
    - The real Zalo client check is skipped. It needs the user's `zmp login` and an outward deploy (`deploy:dev`).
    - The Mini App's production API base URL (absolute backend URL, Zalo domain allow-list) is not set. It depends on request R1 and belongs to E02.
    - Setting the Zalo top-bar title per page (`setNavigationBarTitle`) is deferred to E02.
  - **Next:** user review.

### 2026-11-23 (Session 1, close)
- **Verified:** user approved E01-T06 on 2026-11-23 after review of commit `31f9184`. The real Zalo simulator or device check stays open for the user (`zmp login`, `deploy:dev`), as stated in the acceptance criteria.
- **Changes:** brief moved to `tasks/completed/`; Epic 01 checkbox ticked; ADR-001 and ADR-002 implementation status updated.
- **Next:** user selects the next task (E01-T07 foundation gate closes Phase A).
