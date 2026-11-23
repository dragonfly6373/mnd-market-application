# Epic 01: Monorepo Foundation

**Status:** COMPLETE (2026-11-23): every task approved; archived to `tasks/completed/`.
**Goal:** the Yarn workspace, shared packages, and two empty app shells that every buyer journey builds on, with lint, test, and build gates in place.
**Ownership:** whole repository (ADR-001 D2).

## Reading List
- [ADR-001](../../adr/001-storefront-architecture.md) D2–D5, D11–D14
- [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §2, §3, §5, §9–§13
- [Plan](../../plans/storefront-plan.md) Phase A

## Prerequisites and Boundaries
- Prerequisite: ADR-001 approved (2026-11-23).
- No backend calls are made in this epic; `api-client` is tested against a stubbed `fetch`.
- No buyer screens beyond an empty home route.
- No secret in any file this epic creates (ADR-001 D13).

## Tasks
- [x] **E01-T01: Workspace root.** Yarn 1 workspaces (`apps/*`, `packages/*`), root scripts (`lint`, `test`, `build`), shared ESLint and Vitest config, `.gitignore` (`node_modules`, `dist`, `local.env`), `local.env.example` with public values only, Node 22 pin, git init. **Complete (approved 2026-11-23):** [brief](E01-T01-workspace-root.md); commit `75418e1`; `yarn lint` pass, `yarn test` 4/4, `yarn build` pass (no workspaces yet).
- [x] **E01-T02: `packages/styles`.** Tokens as CSS custom properties, Sass breakpoints, mixins, base, vendored MDI font with licence, `$used` icon subset that fails on unknown names. **Complete (approved 2026-11-23):** [brief](E01-T02-styles-package.md); commit `9e3cf27`; `yarn lint` pass, `yarn test` 116/116, `yarn build` pass (styles 4,911 bytes).
- [x] **E01-T03: `packages/api-client`.** Transport over `fetch`, base URL config, envelope unwrap to `{ data, meta }`, one error type with `kind`, `X-API-Key` and bearer injection, request ID, provisional mock switch. **Complete (approved 2026-11-23):** [brief](E01-T03-api-client.md); commit `d070c09`; `yarn lint` pass, `yarn test` 45/45, `yarn build` pass.
- [x] **E01-T04: `packages/shared-logic`.** `useClusterStore`, `useCartStore` (stall → cart ID), `useSessionStore` (memory only), safe storage wrapper, query client and key factory, VND formatter, time-slot helper. **Complete (approved 2026-11-23):** [brief](E01-T04-shared-logic.md); commit `fdeb431`; `yarn lint` pass, `yarn test` 107/107, `yarn build` pass.
- [x] **E01-T05: `apps/buyer-web` shell.** Vite React 18 app, router, layout, loading/empty/error states, accessible confirmation dialog, one style entry. **Complete (approved 2026-11-23):** [brief](E01-T05-buyer-web-shell.md); commit `7b8b809`; `yarn lint` pass, `yarn test` 153/153, `yarn build` pass, `yarn test:e2e` 10/10 (360 px and desktop).
- [x] **E01-T06: `apps/buyer-zalo-app` shell.** ZMP project with `zmp-sdk`, router, layout, the same states and dialog, one style entry, no secret in config. **Complete (approved 2026-11-23):** [brief](E01-T06-buyer-zalo-app-shell.md); commit `31f9184`; created `packages/ui` (ADR-002); `yarn lint` pass, `yarn test` 171/171, `yarn build` pass, `yarn test:e2e` 10/10 web and 4/4 Zalo; the real Zalo client check is left to the user (`zmp login`, `deploy:dev`).
- [x] **E01-T07: Foundation gate.** All root gates pass; dependency-direction test; bundle size baseline for both apps. **Complete (approved 2026-11-23):** [brief](E01-T07-foundation-gate.md); commit `2ddeef5`; `yarn check:deps` and `yarn test` 178/178, `yarn lint` and `yarn build` pass, `yarn test:e2e` 10/10 web and 4/4 Zalo; baseline in SAD §13 (FCP 1,784 ms, over budget, follow-up for the user).

## Verification Gates
- `yarn lint`, `yarn test`, `yarn build` pass at the root.
- The dependency-direction test (SAD §2) passes.
- `buyer-web` and `buyer-zalo-app` start and show the empty home screen; sizes are recorded.

## Notes
- 2026-11-23: epic proposed with the plan and approved by the user.
- 2026-11-23: [ADR-002](../../adr/002-shared-ui-package.md) (approved during E01-T06) adds `packages/ui`. E01-T06 creates it and moves the E01-T05 components into it. E01-T07's dependency-direction test covers the ADR-002 D3 table, and its brief has been updated to match.
- 2026-11-23: E01-T07 approved; Phase A exit met except the D14 FCP budget (1,784 ms measured, SAD §13), which is recorded as failing; Zalo cold start and the real Zalo client check wait for the user. Epic archived.
