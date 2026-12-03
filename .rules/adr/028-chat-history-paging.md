# ADR-028: Chat History Paging Through `meta.cursor`

**Status:** APPROVED (autopilot, 2026-12-04, run 22). Supersedes in part [ADR-026](026-built-order-chat-contract.md) D2 (older pages "not read yet"); decides no policy.
**Date:** 2026-12-04
**Backend records relied on:** backend ADR-084 (`GET /me/conversations/{id}/messages?cursor&limit`, newest first, `meta.cursor` `null` on the last page); nothing new is requested.

## 1. Decisions

| # | Decision |
|---|---|
| D1 | The screen still reads and polls the newest page (`limit=100`, every `CHAT_POLL_MS`). When `meta.cursor` is not `null`, a "Xem tin nhắn cũ hơn" button sits above the oldest message. |
| D2 | A click reads one older page with that cursor (and the next click uses the cursor of the page just read). Older pages are kept in the hook's memory beside the query, oldest page first, and merged with the newest page without repeating a message ID. They are not put in a query key, a URL or storage (ADR-026 personal-data rule), and are dropped with the screen. |
| D3 | The reader keeps their place: the component notes the position of the first message before the read and scrolls the window by how far it moved afterwards. |
| D4 | A failed read of an older page keeps every message shown and shows the generic problem text with the button still available. |
| D5 | Known limit (a local assumption, confirmed by user decision 2026-12-04 (G)): if more than one newest page of messages arrives between two polls, messages between the older pages and the newest page would be missing; the 20 messages a minute limit (backend ADR-084) makes that impossible in practice. |

## 2. Deferred and rejected scope

Loading older pages automatically while scrolling (deferred); an infinite query (rejected: its refetch would re-read every page with stale cursors on each poll).

## 3. Tasks authorized

[E08-T08](../tasks/completed/E08-T08-chat-history-paging.md).
