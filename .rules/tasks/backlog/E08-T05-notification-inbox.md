# E08-T05 Notification inbox and promotions opt-in (M6, M7)

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/08-multi-stall-chat-notifications.md](../08-multi-stall-chat-notifications.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D7; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §5.1
- **Backend Contracts:** R40 / backend ADR-085 (built in parallel; provisional adapter until committed)
- **Prerequisites:** Epic 07 complete; user decision 2026-12-03 (decision 24)
- **Status:** backlog

## Objective
Both apps: an inbox page (list, unread count, mark read, mark all read) and a promotions opt-in toggle in account settings, off by default. Excludes push changes.

## Acceptance Criteria
- [ ] List, unread badge, mark read, mark all read; empty and error states.
- [ ] Promotions toggle, off by default.
- [ ] Web and Mini App at phone width; provisional marker if mocked.
- [ ] Lint, deps, touched tests, build. No personal data logged.

## Implementation Steps
- [ ] Read the cited contract and the nearest owning code and test.
- [ ] Implement the smallest slice and run focused validation.
- [ ] Run the scoped gates (lint, check:deps, touched vitest files, build, `npx playwright test --list`); e2e is host only.

## Session Notes & Progress Ledger
