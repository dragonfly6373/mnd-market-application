# E01-T07 Foundation Gate

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main`
- **Parent Epic:** [Epic 01](01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D2, D14; [ADR-002](../../adr/002-shared-ui-package.md) D3; [SAD](../../specs/02-1_SAD_Storefront.md) §2, §13; [Plan](../../plans/storefront-plan.md) Phase A exit
- **Backend Contracts:** none
- **Prerequisites:** E01-T01 … E01-T06 approved
- **Status:** approved (2026-11-23)

## Objective
Close Phase A: add an architecture test that enforces the SAD §2 dependency direction as amended by [ADR-002](../../adr/002-shared-ui-package.md) D3. Apps never import each other, and apps import neither `@mnd-market/api-client` nor `@tanstack/react-query` directly. `api-client` imports no other package, and `shared-logic` imports only `api-client`. `ui` imports only `shared-logic` (constants and helpers) and `styles` (Sass mixins), with no router. No package imports `zmp-sdk`, and only `ui` contains React DOM components, run every root gate, and record the bundle baseline for both apps. Fix only what the gate exposes.

## Acceptance Criteria
- [x] The dependency-direction test fails on a deliberate bad import and passes on the real tree
- [x] `yarn lint`, `yarn test`, `yarn build` pass at the root
- [x] The ledger records `buyer-web` chunk sizes and the `buyer-zalo-app` package size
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
  - Activated by the user (E01-T07 selected 2026-11-23).
  - Prerequisites approved 2026-11-23, briefs in `tasks/completed/`: E01-T01 (`75418e1`), E01-T02 (`9e3cf27`), E01-T03 (`d070c09`), E01-T04 (`fdeb431`), E01-T05 (`7b8b809`) and E01-T06 (`31f9184`).
  - Workspace: `main` at `31f9184`. The only uncommitted changes are the E01-T06 closing docs.
- **References Consulted:** ADR-001 D2, D14; ADR-002 D3; SAD §2, §13; plan §3 Phase A and §4 Phase A exit; Epic 01 verification gates.
- **Drift found:** the plan's Phase A checkboxes (E01-T01..T06) were never ticked when the epic was ticked (RULES §8). This is a routine correction, made with this task's changes.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/`.
- **Next:** startup statement, then wait for approval before editing.
- **Checkpoint (2026-11-23, implementation):**
  - **Hypothesis:** one import checker, run by `yarn test`, reports nothing on the real tree and names every deliberate violation in a fixture. Confirmed.
  - **Checker (`scripts/check-dependencies.js`; `yarn check:deps`; `scripts/check-dependencies.test.js`, 7 tests):**
    - It parses `src/` of every workspace: JavaScript with `espree` 11.2.0 (static, re-export, dynamic and `require` imports, with imported names), and Sass `@use`/`@forward` with comments stripped. It also checks each `package.json`'s `@mnd-market/*` dependencies.
    - Rules: `ROLES` and `ALLOWED` follow SAD §2 and ADR-002 D3, plus the rules listed in SAD §2. Test files may use test tooling and `react-dom/server`.
    - First run on the real tree: 2 findings, both `api-client` tests importing `vitest`. I narrowed the rule to non-test files. It now reports "Dependency direction OK."
    - **Real tree, deliberate bad import:** adding `import { createApiClient } from '@mnd-market/api-client'` to `apps/buyer-web/src/pages/HomePage.jsx` fails `yarn check:deps` (exit 1, `workspace-direction`) and fails `yarn test` (1 failed of 178). Reverted.
    - **Fixture test:** 14 deliberate violations are reported with the expected file, line and rule. Allowed edges, and import-like text in comments and strings, are not reported. Manifests and an unknown workspace are checked, and a file that won't parse is reported.
    - **Mutation checks on the checker:** each of these fails the fixture tests: removing the workspace-boundary rule, the app-import rule, the ui hook rule, the Sass rule or the manifest check, or not stripping Sass comments. All restored.
  - **Verified (Node 22.22.2, Yarn 1.22.22):**
    - `yarn lint`: passed.
    - `yarn test`: 17 files and 178 tests passed (node 134, ui 28, buyer-web 3, buyer-zalo-app 13).
    - `yarn check:deps`: OK.
    - `yarn build`: styles, buyer-web and buyer-zalo-app passed.
    - `yarn test:e2e`: buyer-web 10/10 and buyer-zalo-app 4/4 passed. Both apps open with the empty home screen.
  - **Baseline (recorded in SAD §13):**
    - **buyer-web `dist/` (687,602 bytes):**

      | Chunk | Size (gzip) |
      |---|---|
      | `vendor-react` | 230.38 kB (74.83 kB) |
      | `vendor-data` | 27.40 kB (8.43 kB) |
      | `index` | 10.43 kB (4.29 kB) |
      | `states` | 3.84 kB (1.70 kB) |
      | `rolldown-runtime` | 0.59 kB |
      | `HomePage` | 0.54 kB |
      | `NotFoundPage` | 0.60 kB |
      | `use-page-title` | 0.21 kB |
      | CSS | 9.38 kB (2.83 kB) |
      | MDI font | 403.21 kB |

    - **buyer-zalo-app `www/`:** 811,543 bytes (524,312 zipped), within the 3 MB budget.
  - **FCP (new `apps/buyer-web/scripts/measure-fcp.js`, `measure:fcp`):**
    - Result: median 1,784 ms over 5 runs (1,784, 1,772, 1,796, 1,788, 1,784). **Over the D14 budget of 1.0 s.**
    - Method: an approximation of Lighthouse mobile, as described in SAD §13.
    - Timeline of one run: the HTML ends at 569 ms; the CSS ends at 1,260 ms; `vendor-react` ends at 1,674 ms; `domContentLoaded` is at 1,727 ms; FCP is at 1,780 ms.
    - Reason: the HTML has no content of its own, and on this profile even the external CSS alone lands after 1.0 s.
    - This is recorded, not fixed, per "fix only what the gate exposes" and plan §4: Phase B may close with a budget "recorded as failing with a follow-up task". A follow-up task is proposed to the user.
  - **Secrets:** neither secret-candidate token from the input appears in any source file, `dist/` or `www/`. Bundles contain no `ZMP_TOKEN` and no phone-like number.
  - **Changes:**
    - `scripts/check-dependencies.js` and its test;
    - root `package.json` (`check:deps`, `espree` 11.2.0);
    - `apps/buyer-web/scripts/measure-fcp.js` and `package.json` (`measure:fcp`);
    - `eslint.config.js` (Node globals for `apps/*/scripts`);
    - SAD §2 (enforcement) and §13 (baseline);
    - plan Phase A boxes E01-T01..T06 ticked (the drift found at activation).
  - **Blockers/Decisions:**
    - FCP is over budget. The user decides on a follow-up task.
    - Zalo cold start and the real Zalo client check need the user's device and Zalo account.
  - **Next:** user review. On approval, Epic 01 is complete and is archived to `tasks/completed/`.

### 2026-11-23 (Session 1, close)
- **Verified:** user approved E01-T07 on 2026-11-23 after review of commit `2ddeef5`.
- **Changes:**
  - brief moved to `tasks/completed/`;
  - Epic 01 checkbox ticked, the epic marked COMPLETE and archived to `tasks/completed/`;
  - links updated in `tasks/README.md`, the plan, the processing summary and the briefs;
  - plan box E01-T07 ticked;
  - ADR-001 and ADR-002 implementation status updated.
- **Open:** the FCP follow-up waits for the user's decision. Zalo cold start and the real Zalo client check wait for the user.
- **Next:** user selects the next task (Epic 02, Phase B).
