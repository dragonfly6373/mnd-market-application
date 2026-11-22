# E01-T01 Workspace Root

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (the user ran `git init` and made the first commit `1d175eb` during Session 1)
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D2, D3, D13; [SAD](../../specs/02-1_SAD_Storefront.md) §2
- **Backend Contracts:** none
- **Prerequisites:** none
- **Status:** approved (2026-11-23)

## Objective
Turn the repository root into a Yarn 1 workspace (`apps/*`, `packages/*`) with root scripts `lint`, `test`, `build`; a shared ESLint flat config and Vitest setup; `.gitignore` (`node_modules`, `dist`, `local.env`, ZMP build output); `local.env.example` with public values only; an `engines`/`.nvmrc` pin to Node 22; and `git init` with an initial commit (no push). Replaces the npm default `package.json`. Excludes any app or package code.

## Acceptance Criteria
- [x] `yarn install` at the root succeeds and creates `yarn.lock`; no `package-lock.json` remains
- [x] `yarn lint`, `yarn test`, `yarn build` run at the root and pass with no workspaces yet (or skip cleanly)
- [x] `git status` shows `local.env` ignored; the initial commit is local only
- [x] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [x] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [x] Read the cited ADR decisions and SAD sections
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice and run focused validation
- [x] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-23 (Session 1)
- **Verified:** activated by the user (E01-T01 selected 2026-11-23). Prerequisites: none. Workspace: not a git repository; root holds only the npm default `package.json`, `CLAUDE.md`, and `.rules/`. Node v22.22.2, Yarn 1.22.22.
- **References Consulted:** ADR-001 D2, D3, D13; SAD §2; Epic 01; plan Phase A.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/` (plain `mv`, no git yet).
- **Blockers/Decisions:** user approved `git init` and a local first commit, no push (2026-11-23). The first commit will include `.rules/input/SAD_Storefront_Application.md` with the dev Zalo secret, per the user's ADR-001 D13 decision.
- **Next:** startup statement, then wait for approval before editing.

### 2026-11-23 (Session 1, implementation)
- **Hypothesis:** `yarn install` and all three root gates pass with no workspaces yet. Confirmed after two fixes (below).
- **Verified (Node v22.22.2, Yarn 1.22.22):**
  - `rm -rf node_modules && yarn install --frozen-lockfile` → success; `yarn.lock` created; no `package-lock.json`. Warnings: "Workspaces can only be enabled in private projects" comes from `node_modules/eslint/package.json` (declares `workspaces`, not private), a harmless Yarn 1 quirk; the root is `private: true`.
  - `yarn lint` → pass. `yarn test` → 1 file, 4/4 pass. `yarn build` → "No workspace defines "build"; nothing to run.", exit 0.
  - Runner check in a scratch copy: skips a workspace without the script, runs `packages/*` before `apps/*`, and exits 3 when a workspace build exits 3. No arguments → usage, exit 2.
  - `git check-ignore -v local.env node_modules` → both ignored. The Zalo secret appears only in `.rules/input/SAD_Storefront_Application.md`.
  - No remote-tracking refs; nothing pushed.
- **References Consulted:** ADR-001 D2, D3, D13; SAD §2; `mnd-admin-webapp` tool versions.
- **Changes:** `package.json` (Yarn 1 workspaces `packages/*` then `apps/*`, `private`, `UNLICENSED`, `type: module`, `engines` node 22, `packageManager` yarn@1.22.22, scripts, dev deps `@eslint/js` 10.0.1, `eslint` 10.15.0, `globals` 17.14.0, `vite` 8.3.5, `vitest` 5.1.0), `yarn.lock`, `eslint.config.js`, `vitest.config.js`, `scripts/run-workspaces.js` and its test, `.gitignore`, `local.env.example` (public values only), `.nvmrc`.
- **Blockers/Decisions:**
  - `vite` added at the root: Vitest 5 needs it as a peer and fails without it. 8.3.5 chosen (released 2026-10-21); E01-T05 confirms it for the web app.
  - Root `build` uses `scripts/run-workspaces.js`, because `yarn workspaces run` fails when a workspace lacks the script. The first test run exposed per-pattern sorting; fixed by documenting pattern order and listing `packages/*` before `apps/*`.
  - Deviation: the ZMP build-output ignore is deferred to E01-T06, where the actual output folder is known.
  - The user ran `git init` (branch `main`), committed the docs as `1d175eb`, and added an `origin` remote on GitHub. That commit contains the dev Zalo secret (ADR-001 D13). Nothing is pushed.
- **Next:** local commit of this task (no push), then user review.

### 2026-11-23 (Session 1, close)
- **Verified:** user approved E01-T01 on 2026-11-23 after review of commit `75418e1`.
- **Changes:** brief moved to `tasks/completed/`; Epic 01 checkbox ticked; ADR-001 implementation status updated.
- **Next:** user selects the next task (E01-T02 or E01-T03).
