# E08-T04 Order chat (M2–M5)

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/08-multi-stall-chat-notifications.md](08-multi-stall-chat-notifications.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D6; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §5.1
- **Backend Contracts:** R39 / backend ADR-084 (approved by decision 24; its buyer routes, E21-T02, are **not committed** in `/mnd-store-api` yet): **PROVISIONAL mock and adapter** (`chat/chat.js`, `mocks/chat.mock.js`), shapes from our R39 request and ADR-084 A2, A5, A6
- **Prerequisites:** Epic 07 complete; user decision 2026-12-03 (decision 24)
- **Status:** approved (autopilot run 20, 2026-12-03) as built behind a provisional mock; the real contract is E08-T06

## Objective
Both apps: on the order detail the buyer starts a conversation bound to the order, text only, can report a message, and sees a notice that the conversation is kept 90 days after the order closes. Excludes seller and staff screens.

## Acceptance Criteria
- [x] Buyer starts and sends text; no attachments; length limit confirmed by user decision 2026-12-04 (G).
- [x] Report action; 90-day notice.
- [x] Empty, error, closed-order states; web and Mini App at phone width.
- [x] Lint, deps, touched tests, build. Message text never logged.

## Implementation Steps
- [x] Read the cited contract and the nearest owning code and test.
- [x] Implement the smallest slice and run focused validation.
- [x] Run the scoped gates (lint, check:deps, touched vitest files, build, `npx playwright test --list`); e2e is host only.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 20)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest: shared-logic chat (6 tests), both apps' OrderChat.test.jsx (3 each), ui and styles tests, Orders and order-detail neighbours (91 tests in 8 files): all passed; `yarn build` OK (the new icon `send` resolved); `npx playwright test --list`: web 116, Mini App 48. Full suite: not run (scoped per testing plan; Epic 08 does not close in this run, E08-T06 remains). E2E host only: new `chat.spec.js` in both apps; not run here.
- **References Consulted:** ADR-025 D6; backend ADR-084 (D1-D4, A1-A10) and tasks E21-T02/T03 (unchecked); the R39 request (`/contracts/backend-requests/processed/`).
- **Changes:** `shared-logic/src/chat/chat.js` (+ test), `mocks/chat.mock.js`, `ui/components/Chat.jsx`, `_chat.scss`, icon `send`, both `OrderDetailPage.jsx` and `AppLayout.jsx` (cache reset), tests, e2e specs.
- **Blockers/Decisions:** every wire shape was an ASSUMPTION until the backend builds E21-T02: the routes and fields of `chat.js` header; text limit 1000 and note limit 200 (ADR-084 A2, A6); polling every 15 s (the Mini App has no chat push); the chat section shows on every order status (the backend refuses a purged order with 404, shown as "quá thời gian lưu"); messages are newest-last with no older-page control; a reported message is remembered only for the screen's lifetime. Staff review UI is not this repository (ADR-084 A10). No mocked 404 is produced on the normal path. The 1000-character cap, polling every 15 s and the purged-chat copy are confirmed by user decision 2026-12-04 (G).
- **Next:** E08-T06: adopt the real R39 contract once the backend commits E21-T02.

### 2026-12-03 (orchestrator, host evidence)
- **Verified:** PASSED on host e2e (scoped gate) at 8f31fbe (orchestrator, 2026-12-03): lint clean, vitest (changed) 725/725, build OK, buyer-web cart/chat/inbox 6/6, buyer-zalo-app chat/inbox 2/2 (`logs/host-gate-market-scoped-8f31fbe.log`). Full suite: not run (scoped per testing plan).
- **Lessons:** below the mobile breakpoint the account toggle shows only its icon, so open the menu with `page.getByRole('banner').locator('summary')`; the open account menu covers the page on desktop, so close it before acting and reopen it to check its link; a server-confirmed control (promotions opt-in) is clicked and awaited with `toBeChecked()`, never `check()` (70d60ce).
