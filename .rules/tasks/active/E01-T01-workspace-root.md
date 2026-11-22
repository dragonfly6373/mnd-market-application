# E01-T01 Workspace Root

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (created by `git init` in this task; the directory is not a git repository at activation)
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D2, D3, D13; [SAD](../../specs/02-1_SAD_Storefront.md) §2
- **Backend Contracts:** none
- **Prerequisites:** none
- **Status:** active

## Objective
Turn the repository root into a Yarn 1 workspace (`apps/*`, `packages/*`) with root scripts `lint`, `test`, `build`; a shared ESLint flat config and Vitest setup; `.gitignore` (`node_modules`, `dist`, `local.env`, ZMP build output); `local.env.example` with public values only; an `engines`/`.nvmrc` pin to Node 22; and `git init` with an initial commit (no push). Replaces the npm default `package.json`. Excludes any app or package code.

## Acceptance Criteria
- [ ] `yarn install` at the root succeeds and creates `yarn.lock`; no `package-lock.json` remains
- [ ] `yarn lint`, `yarn test`, `yarn build` run at the root and pass with no workspaces yet (or skip cleanly)
- [ ] `git status` shows `local.env` ignored; the initial commit is local only
- [ ] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [ ] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [ ] Read the cited ADR decisions and SAD sections
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
### 2026-11-23 (Session 1)
- **Verified:** activated by the user (E01-T01 selected 2026-11-23). Prerequisites: none. Workspace: not a git repository; root holds only the npm default `package.json`, `CLAUDE.md`, and `.rules/`. Node v22.22.2, Yarn 1.22.22.
- **References Consulted:** ADR-001 D2, D3, D13; SAD §2; Epic 01; plan Phase A.
- **Changes:** brief moved from `tasks/backlog/` to `tasks/active/` (plain `mv`, no git yet).
- **Blockers/Decisions:** user approved `git init` and a local first commit, no push (2026-11-23). The first commit will include `.rules/input/SAD_Storefront_Application.md` with the dev Zalo secret, per the user's ADR-001 D13 decision.
- **Next:** startup statement, then wait for approval before editing.
