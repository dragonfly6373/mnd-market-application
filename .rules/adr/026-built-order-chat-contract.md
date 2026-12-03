# ADR-026: Adopt the Built Order Chat Contract (R39)

**Status:** APPROVED (autopilot, 2026-12-03, run 21). The policy choices (one conversation per order, buyer starts, text only, report, 90 days) are the user's (decision 24, M2–M5); this ADR decides none.
**Date:** 2026-12-03
**Supersedes in part:** [ADR-025](025-multi-stall-chat-notifications.md) D6 (the provisional wire shapes; the behavior stays).
**Backend records relied on** (read in `/mnd-store-api` `sandbox/main` at `ff4dc0e5`): backend ADR-084 and `MARKET-REQ-2026-12-03-buyer-seller-chat.ANSWER.md`; `ChatBuyerController`, `ConversationView`, `ChatRefusalReason`.

## 1. Decisions

| # | Decision |
|---|---|
| D1 | The client calls the built routes: `POST /me/orders/{orderId}/conversation` (`201` created, `200` existed), `GET /me/conversations`, `GET /me/conversations/{id}/messages`, `POST …/messages`, `POST …/messages/{messageId}/report`. The conversation has `id, orderId, storeId, createdAt, lastMessageAt`; the provisional `purgeAt` is gone. |
| D2 | Messages arrive newest first; the client reads the newest 100 (`limit=100`) and shows them oldest first. Older pages (`meta.cursor`) are not read yet (deferred). |
| D3 | Refusals are told apart by `errors[0].reason`, with the status as the fallback: `conversationExpired` → "quá thời gian lưu"; `orderClosed` (and any other `409`) → the order is closed, reading stays; `rateLimited` (429); `invalidText`; `ownMessage` (only the stall's messages can be reported); `orderNotFound`, `conversationNotFound`, `messageNotFound` and any other `404` → "not in your account". Each has Vietnamese copy in `Chat.jsx`. |
| D4 | Limits follow the backend: text 1–1000 after trim, report note at most 200, 20 messages a minute. The client still blocks an empty or over-long text before sending. |
| D5 | The mock follows the contract (newest first, reasons, `200`/`201`, an order closed, an expired order, the 20-message cap); the "provisional" markers are removed. |

## 2. Deferred and ASSUMPTIONs
- Older message pages; the seller-side and staff-review screens (not ours).
- confirmed by user decision 2026-12-04 (G) (backend ADR-084 A2-A7): the 20 a minute rate, the 1000-character cap, and "closed" = canceled, completed, archived or every line delivered. The 15 s re-read is ours (confirmed by user decision 2026-12-04 (G)).

## 3. Delivered by
E08-T06.
