# ADR-025: Option 7: Multi-Stall Cart, Chat and Notifications

**Status:** APPROVED (autopilot, 2026-12-03, run 19) for the **scope, the plan and the one buildable slice (D1)**. Every product choice in §2 is **OPEN (needs user decision)**: the recommendations are not decided and nothing depends on them yet.
**Date:** 2026-12-03
**Authority:** user decision 2026-12-03 (decision 16: "stage for unparking immediately after Option 5 completes"; run 19 order: Option 7 is unparked). Amends [ADR-001](001-storefront-architecture.md) §3 "Deferred" (multi-stall carts, in-app chat) and D6 only if option M-A is chosen.
**Backend records relied on** (read in `/mnd-store-api` `sandbox/main`, quoted):
- backend ADR-047 D8: "One cart, one order, and one payee per stall. A cart is already scoped to one store, so a multi-stall cart is deferred."; §3 "Multi-stall carts and one payment for several stalls." and "in-app buyer–seller chat" are out of scope. `grep` of `modules/` finds no conversation, message or chat model (only `PublicStallContact`, the Zalo contact).
- backend ADR-050 / Web Push (`WebPushController`, `WebPushTemplates`): order-status messages; ADR-082 D8 adds `booking_reminder` and `booking_waitlist_open`, "fixed text per event … and the path `/bookings`: no name, phone, address or amount". The channel list is `web_push`; Zalo ZNS is not live. There is no list of sent messages.
**Backend requests (written, none answered):** [multi-stall checkout](/contracts/backend-requests/MARKET-REQ-2026-12-03-multi-stall-checkout.md), [buyer–seller chat](/contracts/backend-requests/MARKET-REQ-2026-12-03-buyer-seller-chat.md), [notification inbox and events](/contracts/backend-requests/MARKET-REQ-2026-12-03-notification-inbox-and-events.md).
**Tasks:** [Epic 08](../tasks/08-multi-stall-chat-notifications.md); plan [multi-stall-chat-notifications-plan](../plans/multi-stall-chat-notifications-plan.md).

## 1. Decisions

| # | Decision |
|---|---|
| D1 | **Build now (needs no decision, no missing route):** the service worker opens the bookings list for a booking push (E08-T01). Before this, a tap on `booking_reminder` or `booking_waitlist_open` (path `/bookings`) fell back to `/orders`, because the worker allowed only order paths. The booking text is shown as sent, the generic fallback is "Lịch đặt của bạn có cập nhật mới.", and the two events never replace each other (tag by event). |
| D2 | **Everything else waits** for the answers in §2 and, where marked, for the backend. No provisional mock is built for chat or the inbox: their shapes are requests, and inventing a UI before the policy answers would decide it. |
| D3 | The three requests are separate files because they are separate backend modules; the chat request and the inbox request cross-reference the push event list. |

## 2. OPEN (needs user decision)

| # | Question | Options | Recommendation (not decided) |
|---|---|---|---|
| M1 | Several stalls at once | **M-A** several per-stall carts listed together, each checked out alone; **M-B** one screen, one order per stall, batch route; **M-C** one payment for all | M-A: no backend change, keeps one payee per order (backend ADR-047 D8, ADR-060). Replaces ADR-001 D6's "keep or start new" dialog by a cart list. |
| M2 | Chat scope | per order / per stall / free-form | per order |
| M3 | Chat moderation | report and review / keyword filter / none | report and review by platform staff |
| M4 | Chat retention | 90 days after the order closes / 1 year / keep | 90 days |
| M5 | Chat starter and attachments | buyer-only text / both sides / photos | buyer starts, text only |
| M6 | Which events notify | order status and booking (built) + survey invitation + unpaid-order reminder + chat message / promotions | built events + survey invitation + unpaid-order reminder; promotions only with an opt-in |
| M7 | Inbox | build an in-app list of sent messages / none | build it (the Mini App has no Web Push) |

## 3. Deferred and Rejected
- **Deferred:** every item of §2 until answered; Zalo ZNS (backend not live); a merchant chat screen (`mnd-admin-webapp`, not this repository).
- **Rejected:** a client-side cart merge or a combined price (ADR-001 D5: the backend owns totals); one payment across payees (M-C, a money-holding non-goal); showing a message body in a push (backend ADR-082 D8).

## 4. Tasks Authorized
E08-T01 (built); E08-T02..T05 are staged in the epic and blocked on §2 and the three requests.
