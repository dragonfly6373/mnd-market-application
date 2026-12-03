# E08-T05 Notification inbox and promotions opt-in (M6, M7)

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/08-multi-stall-chat-notifications.md](08-multi-stall-chat-notifications.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D7; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §5.1
- **Backend Contracts:** R40 / backend ADR-085, **built and committed** (E21-T01; `BuyerInboxController`, read in `/mnd-store-api`): `GET /me/notifications`, `POST /me/notifications/{id}/read`, `POST /me/notifications/read-all`, `GET`/`PUT /me/notification-preferences` with the channel `promotions`; no provisional adapter
- **Prerequisites:** Epic 07 complete; user decision 2026-12-03 (decision 24)
- **Status:** approved (autopilot run 20, 2026-12-03)

## Objective
Both apps: an inbox page (list, unread count, mark read, mark all read) and a promotions opt-in toggle in account settings, off by default. Excludes push changes.

## Acceptance Criteria
- [x] List, unread badge, mark read, mark all read; empty and error states.
- [x] Promotions toggle, off by default.
- [x] Web and Mini App at phone width; provisional marker if mocked.
- [x] Lint, deps, touched tests, build. No personal data logged.

## Implementation Steps
- [x] Read the cited contract and the nearest owning code and test.
- [x] Implement the smallest slice and run focused validation.
- [x] Run the scoped gates (lint, check:deps, touched vitest files, build, `npx playwright test --list`); e2e is host only.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 20)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest: shared-logic notifications (inbox.test.js, 9 tests) and mocks, ui Inbox.test.jsx (4), both apps' Inbox.test.jsx (4 each), app shell tests, Notifications, Orders, SignIn, Bookings: all passed; `yarn build` OK; `npx playwright test --list`: web 114, Mini App 47. Full suite: not run (scoped per testing plan). E2E host only: new `inbox.spec.js` in both apps; not run here.
- **References Consulted:** ADR-025 D7; backend ADR-085 and `BuyerInboxController`, `BuyerInboxItemView`, `PaginationMetadata` (meta `cursor`, `unreadCount`), `NotificationPreferenceRequest` (`web_push|promotions`).
- **Changes:** `shared-logic/src/notifications/inbox.js` (+ test), `mocks/inbox.mock.js`, `notifications.mock.js` (promotions channel), `ui/components/Inbox.jsx` (+ test, `_inbox.scss`), both `InboxPage.jsx`, routes, `AppLayout.jsx` (account menu "Hộp thư" with count, dot on the toggle, cache reset), layout styles, e2e specs.
- **Blockers/Decisions:** confirmed by user decision 2026-12-04 (G): unread badge placement = a count in the account-menu item "Hộp thư" plus a decorative dot on the account toggle (no change to the toggle's name); the inbox page route is `/inbox`; the promotions opt-in sits on the inbox page (not the web-only `/notifications` page) so the Mini App has it too; the unread count refreshes on load, focus and after a read mark (no polling); a message path opens only `/orders`, `/bookings`, `/surveys` (client allow-list). Backend ADR-085 B1-B7 (30-minute payment reminder, 30-day retention) are confirmed by user decision 2026-12-04 (G).
- **Next:** E08-T04.

### 2026-12-03 (orchestrator, host evidence)
- **Verified:** PASSED on host e2e (scoped gate) at 8f31fbe (orchestrator, 2026-12-03): lint clean, vitest (changed) 725/725, build OK, buyer-web cart/chat/inbox 6/6, buyer-zalo-app chat/inbox 2/2 (`logs/host-gate-market-scoped-8f31fbe.log`). Full suite: not run (scoped per testing plan).
- **Lessons:** below the mobile breakpoint the account toggle shows only its icon, so open the menu with `page.getByRole('banner').locator('summary')`; the open account menu covers the page on desktop, so close it before acting and reopen it to check its link; a server-confirmed control (promotions opt-in) is clicked and awaited with `toBeChecked()`, never `check()` (70d60ce).

### 2026-12-03 (autopilot run 21, alignment with the final backend ADR-085)
- **Verified:** read `BuyerInboxController` and the R40 answer at `ff4dc0e5`: routes, `meta.unreadCount`, `promotions` default off, events (`payment_reminder`, `chat_message` with `/orders/{id}`, `survey_reminder`) already match the client; vitest (inbox, ui Inbox, both apps' pages) 287 passed; lint clean; build OK. Full suite: not run (scoped per testing plan).
- **Changes:** the inbox page says "Thông báo được lưu 30 ngày, sau đó sẽ bị xóa." (backend retention, confirmed by user decision 2026-12-04 (G)); `inbox.test.js` covers the new events and an unknown one.
- **Next:** none.

### 2026-12-04 (orchestrator, host evidence)
- **Verified:** PASSED on host full gate at 8fc2cf7 (orchestrator, 2026-12-04): lint clean, vitest 954/954, build OK, buyer-web e2e 116/116, buyer-zalo-app e2e 48/48 (`logs/host-gate-market-full-8fc2cf7.log`).
