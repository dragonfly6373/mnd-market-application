# E08-T04 Order chat (M2–M5)

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/08-multi-stall-chat-notifications.md](../08-multi-stall-chat-notifications.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D6; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §5.1
- **Backend Contracts:** R39 / backend ADR-084 (built in parallel; provisional adapter until committed)
- **Prerequisites:** Epic 07 complete; user decision 2026-12-03 (decision 24)
- **Status:** backlog

## Objective
Both apps: on the order detail the buyer starts a conversation bound to the order, text only, can report a message, and sees a notice that the conversation is kept 90 days after the order closes. Excludes seller and staff screens.

## Acceptance Criteria
- [ ] Buyer starts and sends text; no attachments; length limit marked ASSUMPTION.
- [ ] Report action; 90-day notice.
- [ ] Empty, error, closed-order states; web and Mini App at phone width.
- [ ] Lint, deps, touched tests, build. Message text never logged.

## Implementation Steps
- [ ] Read the cited contract and the nearest owning code and test.
- [ ] Implement the smallest slice and run focused validation.
- [ ] Run the scoped gates (lint, check:deps, touched vitest files, build, `npx playwright test --list`); e2e is host only.

## Session Notes & Progress Ledger
