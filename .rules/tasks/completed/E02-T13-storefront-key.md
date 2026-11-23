# E02-T13 Single Storefront Key and API Base Configuration

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md) D2, D3; [SAD](../../specs/02-1_SAD_Storefront.md) §5.1, §5.4, §9.1, §12
- **Backend Contracts:** [backend ADR-048](../../backend-api/adr/048-market-buyer-storefront-client.md) D2–D4 (approved, not built); R6 `MARKET-REQ-2026-11-23-mini-app-origin.md` (pending)
- **Prerequisites:** Epic 01 complete (E01-T01..T07 approved 2026-11-23)
- **Status:** approved (2026-11-23)

## Objective
Replace the per-cluster key with the single storefront key. In `packages/shared-logic`: the cluster store holds `{id, name, salesChannelId, regionId}` (version 2; version 1 data dropped), `getSelectedApiKey` is removed, and `createStorefrontApiClient({ baseUrl, publishableKey, fetchImpl })` sends the configured `pk_` key as `X-API-Key`, with or without a session token. Both apps read `VITE_STOREFRONT_PUBLISHABLE_KEY` and show a configuration error screen (from `@mnd-market/ui`) when it is missing or not `pk_`. `local.env.example` lists the key and documents the Mini App's absolute `VITE_API_BASE_URL`. Excludes the cluster picker (E02-T01).

## Acceptance Criteria
- [x] Cluster store tests: a valid version 2 cluster persists and rehydrates; version 1 data with a key is dropped; a cluster without `salesChannelId` is refused
- [x] API client tests: every request carries the configured key, alone and with a bearer token; a non-`pk_` value is refused before any request
- [x] Both apps show the configuration error screen at 360 px when the key is missing or invalid (unit and e2e), and the shell otherwise
- [x] No key value is committed; `local.env.example` holds a placeholder, and the key appears in bundles only as configured
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [x] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [x] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-23 (Session 1)
- **Verified:**
  - Activated by the user (E02-T13 selected 2026-11-23).
  - Prerequisite: Epic 01 complete; E01-T01..T07 approved 2026-11-23, the last at `2ddeef5`; Epic 01 archived in `9cbfc5a`.
  - ADR-003 approved 2026-11-23.
  - Workspace: `main` at `9cbfc5a`, clean.
- **References Consulted:**
  - ADR-003 D2, D3; SAD §5.1, §5.4, §9.1, §12; backend ADR-048 D2–D4.
  - `packages/shared-logic/src/stores/cluster-store.js`, `src/api/storefront-api.js`, `src/index.js`; `local.env.example`.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Next:** startup statement, then wait for approval before editing.

### 2026-11-23 (Session 1, implementation)
- **Approved:** the user approved the startup statement and plan ("Go ahead").
- **Hypothesis:** with one configured `pk_` key passed into `createStorefrontApiClient`, every request carries it with or without a session token. Both apps stop on a configuration screen before any request when the key is missing or not `pk_`. Discriminating checks: the unit tests below, the browser builds with no key and with a non-`pk_` key, and mutations.
- **Verified** (Node 22, from the repository root):
  - `yarn lint`: clean.
  - `yarn test`: 19 files, 188 tests passed. New tests:
    - `shared-logic/src/config/storefront-config.test.js`: the resolver, missing and invalid keys, no echo.
    - `stores.test.js`: v2 persists and rehydrates; v1 with a key is dropped and overwritten as `{cluster: null}, version 2`, with no key left in storage; a cluster without `salesChannelId` or `regionId` is refused.
    - `storefront-api.test.js`: the key alone, then with a bearer token on GET and POST, then alone again after sign-out, against an absolute base URL; missing and non-`pk_` keys refused at creation with no value in the message.
    - `ui/src/components/ConfigurationError.test.jsx`: both problems, `h1`, no button, axe; an unknown value is never printed.
  - `yarn check:deps`: "Dependency direction OK." (`ui` imports only the `ConfigProblem` constant from `shared-logic`.)
  - `yarn build`: both apps built.
  - `yarn test:e2e`: buyer-web 14 passed (phone-360 and desktop shell; `missing-key-phone-360` and `invalid-key-phone-360` on `/` and `/gian-hang/bat-ky`); buyer-zalo-app 8 passed (phone-360 shell; the same two configuration projects under `/zapps/test-app`). The configuration checks assert: the heading and problem code, no navigation or links, no `/api` request, nothing in `mnd-market.*` storage, no console errors, no horizontal scroll at 360 px, axe with colour contrast, and the configured value never shown. Screenshots looked at: centred, readable at 360 px.
  - Bundles: the storefront build contains `pk_e2e_placeholder` once; the no-key build contains no key; the invalid build contains only its own value; none contains the Zalo app ID, so only the two named values reach the bundle.
  - Mutations, each caught and then reverted:
    - unit (`yarn test`): resolver accepts any key (1 failure); key dropped while signed in (1); client accepts a bad key (1); v1 migrated (2); `regionId` not required (2); store left at version 1 (3); screen echoes any value (1);
    - browser: Mini App entry skips the configuration check (4 of 8 failed).
  - `git diff --check`: clean.
  - Zalo client check on a device: not run (this task adds no Zalo API call; the configuration screen is plain DOM, checked in the emulated host).
- **References Consulted:** ADR-003 D2, D3; SAD §2, §5.4, §9.1, §12; backend ADR-048 D2–D4; `zmp-vite-plugin` 1.1.6 `dist/index.mjs` (honours `build.outDir`, writes `app-config.json` there).
- **Changes:**
  - `packages/shared-logic`:
    - new `src/config/storefront-config.js` (`resolveStorefrontConfig`, `isPublishableKey`, `ConfigProblem`) with its test;
    - `stores/cluster-store.js` version 2, without `getSelectedApiKey`;
    - `api/storefront-api.js` takes `publishableKey`;
    - `index.js` exports; the tests.
  - `packages/api-client/src/client.js`: doc comment only.
  - `packages/ui`: `ConfigurationError` with its test, the `.config-error` style, the export.
  - Apps:
    - both `src/main.jsx` and `App.test.jsx` (test key);
    - `e2e/checks.js` (helpers moved from `shell.spec.js`) and `e2e/config.spec.js`;
    - `playwright.config.js` in both apps;
    - buyer-zalo-app: `e2e/builds.js`, `e2e/global-setup.js`, `e2e/zalo-host.js` (takes the build directory), `.env.example` (deploy note).
  - `local.env.example`: an empty `VITE_STOREFRONT_PUBLISHABLE_KEY=` and the Mini App base-URL note.
  - SAD §2 and §5.4: the configuration convention for later tasks. SAD §9.1: the key source.
- **Blockers/Decisions:**
  - Local choices:
    - the resolver takes named values, not `import.meta.env`, so no other `VITE_*` value is inlined;
    - extra e2e builds go to `node_modules/.cache/`, which git, ESLint and the dependency check already skip;
    - the base URL is not validated here.
  - Open item for the first Mini App task that calls the backend: a deployed Mini App build with the default `/api` would call Zalo's origin. That task should either refuse a relative base URL in production Mini App builds, or confirm the deploy configuration.
  - No `local.env` exists on this machine, so a local build shows the configuration screen until the backend team supplies a key.
- **Next:** user review.

### 2026-11-23 (Session 1, close)
- **Approved:** by the user on 2026-11-23 ("Approved"). Implementation commit `b73ed07`.
- **Between review and approval:** a separate maintenance commit `e5080aa` added the buyer-web Nginx image (SAD §2, §3). It builds with `VITE_STOREFRONT_PUBLISHABLE_KEY` as a build argument and refuses a non-`pk_` key, which reuses this task's convention. Its open question about the same-origin check behind the proxy is in SAD §14, for E02-T04. The user also asked for a machine-local `local.env` (gitignored) with a sample `pk_` key.
- **Next:** none; the user selects the next task.
