# E08-T06 Adopt the built order chat contract (R39)

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/08-multi-stall-chat-notifications.md](08-multi-stall-chat-notifications.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-026](../../adr/026-built-order-chat-contract.md) D1–D5; [ADR-025](../../adr/025-multi-stall-chat-notifications.md) D6; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §5.1
- **Backend Contracts:** backend ADR-084 (E21-T02 built, `ff4dc0e5`); `MARKET-REQ-2026-12-03-buyer-seller-chat.ANSWER.md`
- **Prerequisites:** E08-T04 approved; backend E21-T02 built
- **Status:** approved (autopilot run 21, 2026-12-03)

## Objective
Replace the provisional chat shapes in `chat.js`, the mock and `Chat.jsx` with the built contract in both apps. Excludes older message pages and seller or staff screens.

## Acceptance Criteria
- [x] Routes, conversation fields, newest-first messages, `200`/`201` open follow the built contract (`chat.test.js`).
- [x] Every backend refusal reason has Vietnamese copy (`orderClosed`, `conversationExpired`, `rateLimited`, `invalidText`, `ownMessage`, not found).
- [x] The 1000/200 limits match the backend; the mock follows the contract, including the 20-message cap.
- [x] "Provisional" markers removed from code, spec and index.
- [x] Lint, check:deps, scoped vitest, build, e2e listing. Host e2e: not run here (host only).
- [x] No secrets or personal data stored or logged.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 21)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; vitest (shared-logic chat 8 tests, both apps' OrderChat tests, ui components): all passed after fixing two new hook tests that sent before the conversation was cached; `yarn build` OK; `playwright test --list`: web 116, Mini App 48. Full suite: not run (scoped per testing plan). E2E host only; the chat specs are unchanged except comments.
- **References Consulted:** backend `ChatBuyerController`, `ChatRefusalReason`, `ConversationView`, the R39 answer.
- **Changes:** `chat/chat.js` (+ test), `mocks/chat.mock.js`, `mocks/index.js`, `ui/components/Chat.jsx`, both `OrderChat.test.jsx`, both chat e2e comments, SAD §5.1, ADR-026, indexes, epic, README.
- **Blockers/Decisions:** older pages not read (deferred). Backend assumptions (20 a minute, 1000 characters, "closed") are confirmed by user decision 2026-12-04 (G).
- **Next:** E08-T07 (R41 `GET /me/carts`).

### 2026-12-04 (orchestrator, host evidence)
- **Verified:** PASSED on host full gate at 8fc2cf7 (orchestrator, 2026-12-04): lint clean, vitest 954/954, build OK, buyer-web e2e 116/116, buyer-zalo-app e2e 48/48 (`logs/host-gate-market-full-8fc2cf7.log`).
