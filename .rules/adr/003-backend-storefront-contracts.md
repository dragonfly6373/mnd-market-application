# ADR-003: The Storefront Adopts Backend ADR-048–050: One Storefront Key, Buyer Sign-In, Orders, and Zalo Contact

**Status:** APPROVED (2026-11-23). The user chose processing the backend outcomes before Epic 02, answered four intake questions (D4 sign-in time and Zalo phone, D6 web contact, D8 secret), and approved the record as written the same day.
**Date:** 2026-11-23
**Scope:** How the storefront uses the backend's answers to our five requests. It supersedes [ADR-001](001-storefront-architecture.md) in part:
- D4: the per-cluster publishable key;
- D7: Zalo sign-in "requested";
- D8: order creation;
- D9: the web contact behaviour;
- D10: buyer status wording;
- D13: the exception for the dev secret;
- §4: the request list, whose files the backend deleted after recording outcomes (backend ADR-016).

**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4, §5, §7, §8, §9, §12
**Source:** the backend's answers to our requests R1–R5, mapped in [BACKEND_OUTCOMES_PROCESSING_SUMMARY](../specs/BACKEND_OUTCOMES_PROCESSING_SUMMARY.md)
**Backend records relied on:**
- [backend ADR-048](../backend-api/adr/048-market-buyer-storefront-client.md): client, keys, origins, orders, contact;
- [backend ADR-049](../backend-api/adr/049-buyer-self-registration-zalo-mini-app-sign-in.md): self-registration and Zalo Mini App sign-in;
- [backend ADR-050](../backend-api/adr/050-buyer-order-status-notifications.md): buyer order notifications;
- [Zalo Mini App platform reference](../backend-api/specs/E02-T25_Zalo_Mini_App_Platform_Reference.md);
- [backend market buyer storefront plan](../backend-api/plans/market-buyer-storefront-plan.md).

---

## 1. Problem

Our five requests (ADR-001 §4) were answered on 2026-11-23. The backend recorded the outcomes in ADR-048, ADR-049 and ADR-050, all approved and none built, and then deleted the request files. Several answers differ from what ADR-001 and our code assume.

Facts checked on 2026-11-23:

- **Keys.** There is one storefront publishable key per environment, linked to every cluster's sales channel. No response contains a key, and each cluster carries `salesChannelId` and `regionId` (backend ADR-048 D2). Our `shared-logic` cluster store (E01-T04) requires a `pk_` key on every cluster and sends it as `X-API-Key` (`getSelectedApiKey`).
- **Origins and base path.**
  - `buyer-web` is same-origin behind `/api`, which matches our dev proxy and default `baseUrl` (backend ADR-048 D3, D4).
  - The Mini App calls the API cross-origin. Its origin is allow-listed in every environment, and the backend needs that origin from us (backend plan §2, external gates).
  - `zmp-sdk` treats `h5.zdn.vn` under `/zapps/` as Zalo (`appEnv.isMp`, E01-T06). The origin has not been confirmed on a device.
- **Sign-in.**
  - Google sign-in self-registers a new buyer with no roles (backend ADR-049 D1, E02-T24 approved).
  - The Mini App sends `getAccessToken()` and, optionally, a `getPhoneNumber()` token to `POST /auth/zalo-mini-app`, which returns the same login response. To renew, it calls again (D2, D3).
  - `POST /me/customer` returns or creates the buyer's customer (D5).
  - When another account already holds the phone, the response carries `accountLinkAvailable`, and the explicit OTP link is backend E02-T26 (D4).
- **Checkout and orders.**
  - Stall checkout needs a signed-in customer: a guest cart gets `403 signInRequired`, and the cart is claimed at sign-in (backend ADR-048 D7).
  - A cart route completes an authorized checkout into an order (D11, E07-T20; the path is fixed by that task).
  - `GET /me/orders[/{orderId}]` returns a closed `buyerStatus` list: `awaiting_payment_confirmation`, `preparing`, `ready_for_pickup`, `out_for_delivery`, `completed`, `canceled`, `on_hold` (D5, D6).
  - An order carries `storeId` only, and the stall comes from `GET /local-market/stalls?storeId=` (D9).
  - There is no buyer cancellation (D8).
- **Contact.**
  - A stall that opted in returns `contact: {channel: "zalo", zaloUserId, url: null}`, never a phone (backend ADR-048 D10).
  - `openChat({type: "user", id})` works only inside the Zalo client, so `buyer-web` cannot open the chat (platform reference §4).
- **Notifications.** Web Push only: a VAPID public key route, `POST /me/push-subscriptions` and preferences. The Zalo channel is deferred (backend ADR-050 D4, D5, D7).
- **The Zalo secret.** The backend holds it as `ZALO_MINI_APP_SECRET_KEY`, and the client never uses it (backend ADR-049 D2).
  - Until 2026-11-23 a dev copy sat in `.rules/input/SAD_Storefront_Application.md` (the ADR-001 D13 exception), and it remains in local commit `1d175eb`.
  - It was redacted from the working tree on 2026-11-23 (user, D8).

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | Request outcomes | Backend ADR-048–050 are the contracts for R1–R5, mapped in the processing summary. The status of R1–R5 is "accepted, not built" from now on. Each Epic 02 task names the backend tasks it waits for, instead of a request. ADR-001 §4's links point at deleted files, and `INDEX.md` carries a correction note. |
| D2 | Storefront key (supersedes ADR-001 D4 in part) | **One public key per environment, `VITE_STOREFRONT_PUBLISHABLE_KEY`**, which must start with `pk_`; checked at startup. A missing or invalid key shows a configuration error, not the picker. The API client sends it as `X-API-Key` on every request, including requests that also carry a session token (the backend confirms this in E19-T04). The cluster store keeps `{id, name, salesChannelId, regionId}` and no key, persisted as version 2: stored version 1 data is dropped and the buyer picks the cluster again. Carts are created in the selected cluster's `salesChannelId`. |
| D3 | API base URL and Mini App origin | `buyer-web` uses the same origin, `VITE_API_BASE_URL=/api`, unchanged. `buyer-zalo-app` uses an absolute `https://<API host>/api` per environment, as deployment configuration. We give the backend the Mini App origin in a new request, `MARKET-REQ-2026-11-23-mini-app-origin`, as `https://h5.zdn.vn`, to be confirmed on a device. |
| D4 | Sign-in (supersedes ADR-001 D7 in part) | Tokens stay in memory only (ADR-001 D7 and SAD §12, unchanged). <ul><li>**Web:** Google sign-in is asked for **at checkout** (user). Browsing and the cart stay anonymous. A sign-in entry is also available in the header. After sign-in, the guest cart is claimed and checkout continues.</li><li>**Mini App:** `getAccessToken()` and **`getPhoneNumber()` in the same step, optional** (user): if the buyer declines the prompt, sign-in goes ahead without the phone token. Then `POST /auth/zalo-mini-app`. To renew, call it again with a fresh token.</li><li>**Both:** after sign-in, call `POST /me/customer` once.</li><li>**Other login states:** a state the client does not handle, such as `phoneVerificationRequired` or a required second factor, shows an explanation and stops. E02-T05 and E02-T09 read the backend IAM SAD §16 and decide which of these to support.</li><li>**`accountLinkAvailable`:** shows a notice. The OTP link flow (backend E02-T26) is a later task.</li></ul> |
| D5 | Checkout, orders, and status wording (supersedes ADR-001 D8 and D10 in part) | <ul><li>`403 signInRequired` from checkout starts the D4 sign-in and then retries.</li><li>After authorization, the client calls the cart completion route (backend E07-T20) to get the order ID, then loads payment instructions for that order.</li><li>Buyer status wording is one table in `shared-logic` keyed by the seven `buyerStatus` values. An unknown value shows a neutral "Đang xử lý" and logs a development warning.</li><li>The order screen gets the stall through `GET /local-market/stalls?storeId=`.</li><li>There is no cancel button: the order screen tells the buyer to contact the stall (D6).</li></ul> |
| D6 | Contact via Zalo (supersedes ADR-001 D9 in part) | **The Mini App** shows "Liên hệ qua Zalo" when `contact.channel == "zalo"`. It calls `openChat({type: "user", id: zaloUserId, message})`, where the pre-filled message holds only the order display ID, when there is one, and never an address. **`buyer-web` shows a hint, with no button or link** (user): "Liên hệ gian hàng qua Zalo trong ứng dụng MND Market trên Zalo", next to the public location label. A Mini App deep link is deferred until its format is confirmed. `zaloUserId` is personal data: never logged, and never stored outside the query cache. A phone number is still never shown, stored, or logged. |
| D7 | Notifications | **Web Push in `buyer-web` only:** a service worker, subscribing after an explicit buyer action, `POST /me/push-subscriptions` and the preferences routes (backend ADR-050 D4, D5). Payloads carry no personal data, and a tap opens `/orders/{orderId}`. The Mini App has no order notifications until the backend adds the Zalo channel. |
| D8 | The Zalo secret (amends ADR-001 D13) | The Zalo app secret belongs to the backend only (`ZALO_MINI_APP_SECRET_KEY`). The exception that kept a dev copy in our input file ends: the copy was **redacted on 2026-11-23** (user). Commit `1d175eb` still holds it, so the history must be cleaned before any push to a shared remote, and the key must be rotated before production (D13, unchanged). The `RULES.md` §1 invariant drops the exception sentence. |

## 3. Deferred or Rejected

- **Deferred:**
  - The identity-link flow (backend E02-T26).
  - A Mini App deep link from the web.
  - Zalo order notifications (backend ADR-050 D7).
  - Buyer cancellation (backend ADR-048 D8).
  - A guest order lookup.
- **Rejected:**
  - Per-cluster keys in the client, which no backend response provides.
  - A `zalo.me/<phone>` link.
  - Showing the backend's raw order status to buyers.

## 4. Consequences

- **New Epic 02 tasks:** the single-key change in `shared-logic` and both apps' configuration comes before E02-T01. The FCP app-shell task, which the user requested from E01-T07, is added to Phase B separately.
- **Updated Epic 02 tasks:**
  - E02-T01, T04, T05, T06 and T07 change their backend dependencies and scope (D2, D4, D5).
  - The Phase C tasks are no longer blocked on requests:

    | Task | Backend task |
    |---|---|
    | E02-T09 | E02-T25 |
    | E02-T10 | E08-T06-B |
    | E02-T11 | E19-T11 |
    | E02-T12 | E15-T04, E15-T08, E08-T16 |

- **SAD:** §4, §5.1, §5.4, §7, §8, §9 and §12 change. `RULES.md` §1 changes (D8).
- **Backend:** one new request about the Mini App origin (D3).
