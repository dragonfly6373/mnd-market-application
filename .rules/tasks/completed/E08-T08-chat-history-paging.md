# E08-T08 Chat History Paging

## Metadata
- **Owner:** not assigned and autopilot (sandbox-autopilot)
- **Branch:** sandbox/main
- **Parent Epic:** [08-multi-stall-chat-notifications.md](08-multi-stall-chat-notifications.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-028](../../adr/028-chat-history-paging.md) D1–D5; supersedes in part ADR-026 D2
- **Backend Contracts:** backend ADR-084 (built); no open MARKET-REQ
- **Prerequisites:** E08-T06 (approved)
- **Status:** approved (autopilot, 2026-12-04)

## Objective
Read older chat messages through `meta.cursor` with a "Xem tin nhắn cũ hơn" control in both apps (shared `useOrderChat` and `OrderChat`), keeping the scroll position. Excludes automatic loading on scroll.

## Acceptance Criteria
- [x] The hook reads older pages by cursor, oldest first, with no duplicate, and reports when there are no more (`chat.test.js`: 2 new tests, 10/10).
- [x] A failed older read keeps the messages and shows the problem (`chat.test.js`).
- [x] Both apps show the control only when a cursor exists, read `cursor=o2`, and scroll by the moved distance (`OrderChat.test.jsx` in each app).
- [x] e2e stubs: the chat specs of both apps read pages of 2, assert the request log has no `cursor` on the newest read and `cursor=o2` on the older read (host only; listed with `npx playwright test --list`: web 118, Mini App 49).
- [x] Gates: `yarn lint`, `yarn check:deps`, touched vitest files, `yarn build`.
- [x] No message text in a URL, query key, log or storage.

## Implementation Steps
- [x] Read ADR-026 D2, backend ADR-084, the hook, the component and the mock.
- [x] Hypothesis: a local older-page state merged with the polled newest page avoids re-reading stale cursors; checked by the hook tests.
- [x] Mock honors `limit` and `cursor` (`o<offset>`); component button and scroll anchor; tests and e2e stubs.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, autopilot run 22)
- **Verified:** vitest (chat, mocks, notifications, both OrderChat and Orders tests) 66/66 passed with `--maxWorkers=2`; `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; `npx playwright test --list`: 118 and 49. Full suite: not run (scoped per testing plan). E2E host only: new "order chat history" spec in both apps; not run here.
- **References Consulted:** ADR-026, backend ADR-084, `chat.js`, `Chat.jsx`, `chat.mock.js`.
- **Changes:** `packages/shared-logic/src/chat/chat.js` (`fetchMessages` returns `{messages, cursor}`; `loadOlder`, `hasOlder`), `mocks/chat.mock.js` (limit and cursor), `packages/ui/src/components/Chat.jsx`, `_chat.scss`, tests, both `e2e/chat.spec.js`, ADR-028.
- **Blockers/Decisions:** ADR-028 D5 records the gap case (confirmed by user decision 2026-12-04 (G)). Host e2e pending.
- **Next:** host e2e of the chat specs.
- **Host evidence:** PASSED on host full gate at `1c46717` (orchestrator, 2026-12-04): lint clean, vitest 958/958, build OK, buyer-web e2e 120/120, buyer-zalo-app 50/50 (after test-only fix `1c46717`: the Mini App root URL has no trailing slash).
