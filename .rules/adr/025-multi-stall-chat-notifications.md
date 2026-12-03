# ADR-025: Option 7: Multi-Stall Cart, Chat and Notifications

**Status:** APPROVED (autopilot, 2026-12-03, run 19) for the scope, the plan and D1. **§2 M1–M7 DECIDED by user decision 2026-12-03 (decision 24)**, each as the recommendation below; recorded in run 20 (D4–D7). Source: `/contracts/backend-requests/STORE-DECISION-2026-12-03-d24-option7-m1-m7.md`.
**Date:** 2026-12-03
**Authority:** user decision 2026-12-03 (decision 16: "stage for unparking immediately after Option 5 completes"; run 19 order: Option 7 is unparked). Amends [ADR-001](001-storefront-architecture.md) §3 "Deferred" (multi-stall carts, in-app chat) and D6 (M-A chosen, D4).
**Backend records relied on** (read in `/mnd-store-api` `sandbox/main`, quoted):
- backend ADR-047 D8: "One cart, one order, and one payee per stall. A cart is already scoped to one store, so a multi-stall cart is deferred."; §3 "Multi-stall carts and one payment for several stalls." and "in-app buyer–seller chat" are out of scope. `grep` of `modules/` finds no conversation, message or chat model (only `PublicStallContact`, the Zalo contact).
- backend ADR-050 / Web Push (`WebPushController`, `WebPushTemplates`): order-status messages; ADR-082 D8 adds `booking_reminder` and `booking_waitlist_open`, "fixed text per event … and the path `/bookings`: no name, phone, address or amount". The channel list is `web_push`; Zalo ZNS is not live. There is no list of sent messages.
**Backend requests:** R38 not needed (M-A); R39 and R40 approved and being built by the backend (store-api run 29). Written files: [multi-stall checkout](/contracts/backend-requests/MARKET-REQ-2026-12-03-multi-stall-checkout.md), [buyer–seller chat](/contracts/backend-requests/MARKET-REQ-2026-12-03-buyer-seller-chat.md), [notification inbox and events](/contracts/backend-requests/MARKET-REQ-2026-12-03-notification-inbox-and-events.md).
**Tasks:** [Epic 08](../tasks/completed/08-multi-stall-chat-notifications.md); plan [multi-stall-chat-notifications-plan](../plans/multi-stall-chat-notifications-plan.md).

## 1. Decisions

| # | Decision |
|---|---|
| D1 | **Build now (needs no decision, no missing route):** the service worker opens the bookings list for a booking push (E08-T01). Before this, a tap on `booking_reminder` or `booking_waitlist_open` (path `/bookings`) fell back to `/orders`, because the worker allowed only order paths. The booking text is shown as sent, the generic fallback is "Lịch đặt của bạn có cập nhật mới.", and the two events never replace each other (tag by event). |
| D2 | ~~Everything else waits~~ **Superseded by D4–D7 (decision 24):** the rest is built, against the real backend contract where committed and a provisional mock otherwise. |
| D3 | The three requests are separate files because they are separate backend modules; the chat request and the inbox request cross-reference the push event list. |

## 2. Product choices (decided by user decision 2026-12-03 (decision 24))

| # | Question | Options | Decision (user decision 2026-12-03 (decision 24)) |
|---|---|---|---|
| M1 | Several stalls at once | **M-A** several per-stall carts listed together, each checked out alone; **M-B** one screen, one order per stall, batch route; **M-C** one payment for all | M-A: no backend change, keeps one payee per order (backend ADR-047 D8, ADR-060). Replaces ADR-001 D6's "keep or start new" dialog by a cart list. (**decided: as recommended**) |
| M2 | Chat scope | per order / per stall / free-form | per order (**decided: as recommended**) |
| M3 | Chat moderation | report and review / keyword filter / none | report and review by platform staff (**decided: as recommended**) |
| M4 | Chat retention | 90 days after the order closes / 1 year / keep | 90 days (**decided: as recommended**) |
| M5 | Chat starter and attachments | buyer-only text / both sides / photos | buyer starts, text only (**decided: as recommended**) |
| M6 | Which events notify | order status and booking (built) + survey invitation + unpaid-order reminder + chat message / promotions | built events + survey invitation + unpaid-order reminder; promotions only with an opt-in (**decided: as recommended**) |
| M7 | Inbox | build an in-app list of sent messages / none | build it (the Mini App has no Web Push) (**decided: as recommended**) |

### User's rationale (verbatim, decision 24)
- **M1 = M-A:** "Preserves strict 1:1 payee-to-merchant alignment for VietQR direct bank transfers and COD, requires zero backend cart schema changes, and avoids turning the platform into a regulated payment custodial intermediary (Decree 248/2026/NĐ-CP)."
- **M2:** "Binding buyer-seller chat sessions strictly to an active `order_id` anchors conversations directly to concrete financial and fulfillment transactions. This simplifies dispute resolution workflows for platform staff in `system-webapp` and eliminates un-anchored seller outreach or general spam."
- **M3:** "Aligns with the platform's community governance model. Reactive reporting combined with administrative audit review avoids the maintenance overhead and false positives of complex automated keyword filtering while satisfying legal marketplace compliance."
- **M4:** "Retaining chat transcripts for 90 days post-fulfillment covers the standard Vietnamese e-commerce dispute and warranty window. Automated purging after 90 days bounds database storage overhead and minimizes long-term PII retention liability."
- **M5:** "Restricting conversation initiation to buyers prevents aggressive or unsolicited seller messaging. Text-only payload support eliminates media storage overhead, malware/NSFW content screening requirements, and S3/media pipeline complexity for Phase 1."
- **M6:** "Prioritizes high-utility transactional signals (order status changes, booking updates, survey invites, abandoned payment reminders) while requiring explicit buyer opt-in for promotional broadcasts. This preserves push notification delivery reputation and prevents buyer notification fatigue."
- **M7:** "Crucial for cross-channel parity between the Web Storefront and Zalo Mini App. Because Zalo Mini Apps lack native Web Push capabilities on iOS devices, a server-persisted message log (ADR-085) guarantees that Zalo users can inspect their order, booking, and payment notifications within the app."

### Decisions that follow (run 20)

| # | Decision |
|---|---|
| D4 | **M1 = M-A amends [ADR-001](001-storefront-architecture.md) D6 and §3 "Deferred".** The "keep current cart / start a new cart" dialog is replaced: adding a product from another stall keeps every existing cart and opens or reuses that stall's cart. The cart page lists one card per stall, each with its own subtotal (from that cart's query) and its own checkout button; the header count is the sum of quantities over all carts. The client never merges carts or adds prices (ADR-001 D5). Payment stays one payee per order; the platform never holds money for several sellers (Decree 248/2026/NĐ-CP). |
| D5 | **Reading every open cart.** The client holds a map of stall ID → cart reference ([SAD](../specs/02-1_SAD_Storefront.md) §5.1) and reads each cart by its own `GET /carts/{cartId}`. Whether the backend lists a buyer's open carts is checked in E08-T02; if no route does, one small read request is written (no schema change) and the list is built on a provisional adapter. R38 is **not needed** and is closed. |
| D6 | **Chat (M2–M5)** against R39 (backend ADR-084): one conversation per order, started by the buyer only, text only, a report action, a notice "kept 90 days after the order closes". Seller replies come from the merchant side and staff review from the platform side (neither is this repository). Built as E08-T04. |
| D7 | **Inbox (M6, M7)** against R40 (backend ADR-085): a persisted in-app inbox in both apps (list, unread count, mark read) and a promotions opt-in in account settings (off until the buyer turns it on). Built as E08-T05. The inbox is the Mini App's only channel (no Web Push on iOS). |

## 3. Deferred and Rejected
- **Deferred:** Zalo ZNS (backend not live); Zalo ZNS (backend not live); a merchant chat screen (`mnd-admin-webapp`, not this repository).
- **Rejected:** a client-side cart merge or a combined price (ADR-001 D5: the backend owns totals); one payment across payees (M-C, a money-holding non-goal); showing a message body in a push (backend ADR-082 D8).

## 4. Tasks Authorized
E08-T01 (built). After decision 24: E08-T02 (multi-stall cart list, M-A), E08-T05 (inbox, M6–M7), E08-T04 (chat, M2–M5). E08-T03 (batch checkout, M-B) is **cancelled** by M1 = M-A.
