# E02-T11 Contact via Zalo

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md) D6 (supersedes ADR-001 D9 in part), D5 (the order screen tells the buyer to contact the stall); [ADR-001](../../adr/001-storefront-architecture.md) D9 (no merchant phone); [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §3 (platform differences), §4 J3 and J7, §8 (buyer–seller contact), §12 (personal data)
- **Backend Contracts:** [backend ADR-048](../../backend-api/adr/048-market-buyer-storefront-client.md) D10: the public stall profile (`GET /local-market/stalls/{stallId}` and `?storeId=`) returns `contact: {channel: "zalo", zaloUserId, url: null}` only after the stall opts in, and no `contact` key otherwise; [Zalo Mini App platform reference](../../backend-api/specs/E02-T25_Zalo_Mini_App_Platform_Reference.md) §4 (`openChat({type: "user", id, message})`, app-scoped ID, client only). **Not built:** backend E19-T11 (after E02-T25, not started), so this task runs on the provisional stall mock, which already sends `contact` for `stl_mock_evening`.
- **Prerequisites:** E02-T03 (stall detail), E02-T10 and E02-T29 (order detail on both apps), E02-T09 (Mini App platform bindings): all approved.
- **Status:** approved (2026-12-01)

## Objective
Show the stall's Zalo contact where ADR-003 D6 puts it, in shared code plus each app's page:
- `shared-logic`: `toStallProfile()` reads `contact` only as `{ channel: 'zalo', zaloUserId }` when the channel is `zalo` and the ID is a non-blank string, else `null`. The ID stays in the query cache only. `useOrderDetail()` passes the contact on with the stall.
- **Mini App** (`buyer-zalo-app`): a "Liên hệ qua Zalo" button on the stall screen and on the order detail. It calls `openChat({ type: 'user', id: zaloUserId, message })` through the `platform/zalo.js` binding. The pre-filled message holds only the order display ID on the order detail, and is empty on the stall screen. If `openChat` fails, a Vietnamese error shows without the ID.
- **Web** (`buyer-web`): no button or link; the hint "Liên hệ gian hàng qua Zalo trong ứng dụng MND Market trên Zalo" next to the location label, on the same two screens.
- Without a contact, both apps show only the public location label, as now.

**Exclusions:**
- a Mini App deep link from the web, and `contact.url` (deferred, ADR-003 D6);
- an Official Account chat (`type: "oa"`);
- any phone number or `zalo.me/<phone>` link;
- the stall's opt-in (backend E19-T11);
- the real-device `openChat` check with two accounts (backend E19-T11, and our E02-T08 device checks).

## Acceptance Criteria
- [x] `toStallProfile()` keeps `contact` only for `channel: "zalo"` with a non-blank `zaloUserId`; anything else (no key, another channel, a blank ID, a phone-looking `url`) gives `null`; unit tests
- [x] Mini App: "Liên hệ qua Zalo" on the stall screen and the order detail only when the stall has a contact; it calls `openChat` with `type: "user"`, the ID, and the message rule above; an `openChat` failure shows an error and no ID; page tests with a fake binding
- [x] Web: the hint, with no button or link, on the stall screen and the order detail only when the stall has a contact; page tests
- [x] No contact → no button and no hint on either app (stall and order detail)
- [x] The ID is never logged, put in a URL, a query key, storage, or a DOM attribute other than what `openChat` needs; no phone anywhere; checked by test and by grep of the built bundles for the mock ID
- [x] Phone width (360 px) on both apps; e2e for the stall screen on web and in the Mini App
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and `yarn test:e2e` pass

## Implementation Steps
- [x] Read the cited contract and the nearest owning code and tests (`stalls.js`, `orders.js` `useOrderDetail`, `platform/zalo.js`, both `StallPage.jsx` and `OrderDetailPage.jsx`, `ui` `StallHeader` and `OrderDetail`)
- [x] State a local hypothesis and a discriminating check
- [x] Implement the adapter, then the shared UI pieces, then each app; run focused tests after each slice
- [x] Run the required gates; update SAD §8 and §4, the mock comment, and the backend contracts table

## Session Notes & Progress Ledger
### 2026-12-01 (Session 1, activated)
- **Verified:** backend E19-T11 and E02-T25 not started (backend `tasks/19-local-market.md`, `tasks/README.md` at `17732ca`); the contract is accepted (backend ADR-048 D10) and the `openChat` gate is answered (Zalo reference §4). The stall mock already returns `contact` for `stl_mock_evening` (`zl_mock_8841027`, fictional); `toStallProfile()` drops it today.
- **References Consulted:** ADR-003 D5, D6; Storefront SAD §8; backend ADR-048 D10; Zalo reference §4; `stalls.mock.js`; `stalls.js`; `platform/zalo.js`; `Orders.jsx`.
- **Changes:** brief written at activation (as with E02-T17), in `active/`; epic link updated.
- **Blockers/Decisions:** user decision 2026-12-01: activate E02-T11 on the provisional stall mock, with E02-T08 parked. Proposed for approval with the startup statement: the pre-filled message on the order detail is "Đơn hàng #<displayId>", and the stall screen has none.
- **Next:** after approval, `toStallProfile()` contact reading and its tests.

### 2026-12-01 (Session 1, implemented)
- **Hypothesis:** keeping `contact` in `toStallProfile()` and passing a `contact` slot into the shared `StallHeader` and `OrderDetail` covers both screens on both apps, with no platform code in `ui`. The check: page tests where the evening stall shows the contact and the lunch stall does not, plus the bundle grep. Confirmed.
- **Verified:**
  - `yarn lint` passes.
  - `yarn test`: 51 files, 475/475 (462 before the task).
  - `yarn check:deps`: "Dependency direction OK."
  - `yarn build`: both apps.
  - `yarn test:e2e`: 66/66 web and 21/21 Zalo.
  - `grep -rlE "zl_mock_|zl_secret|0901234567"` over `apps/buyer-web/dist` and `apps/buyer-zalo-app/www`: no match. The contact copy is in its own `Contact` chunk on both apps.
  - Screenshots at 360 px seen: the Mini App stall screen and order detail (button, and the failure message), and the web stall screen (hint).
  - The machine was overloaded mid-session (load average 82, 178 MiB free), so two runs were stopped and repeated with fewer workers; the final gates ran normally.
- **References Consulted:** `zmp-sdk/apis` `openChat` types (`type`, `id`, `message?`); Zalo reference §4; backend ADR-048 D10; ADR-003 D6.
- **Changes:**
  - `shared-logic`: `stalls.js` (`toContact`, `contact` on the profile, `zaloContactMessage`), `orders.js` (`useOrderDetail` passes `contact` on), `index.js`, `mocks/stalls.mock.js` comment.
  - `ui`: `components/Contact.jsx` (new), `Stall.jsx` and `Orders.jsx` (`contact` slot), `index.js`, `styles/_contact.scss` (new, tokens only), `styles/index.scss`.
  - `buyer-zalo-app`: `platform/zalo.js` (`openChat`), `pages/StallPage.jsx`, `pages/OrderDetailPage.jsx`, `e2e/zmp-sdk-stand-in.js` (`openChat`).
  - `buyer-web`: `pages/StallPage.jsx`, `pages/OrderDetailPage.jsx`.
  - Tests:
    - `stalls.test.js`: +2, and 2 rewritten (the contact is now kept);
    - `Contact.test.jsx`: new, 3;
    - Mini App `StallPage.test.jsx`: +3, `Orders.test.jsx`: +2;
    - web `StallPage.test.jsx`: +2, and the privacy test narrowed to ADR-003 D6 (the ID may be cached, as the contact only), `Orders.test.jsx`: +1;
    - e2e: web `stall.spec.js` +1, Zalo `stall.spec.js` (button asserted), `orders.spec.js` +1.
  - Storefront SAD §8 ("Built" notes) and the §9 contract row.
- **Blockers/Decisions:** provisional until backend E19-T11. `openChat` on a real device with two accounts is backend E19-T11's check, and ours belongs with the E02-T08 device checks.
- **Next:** user review.

### 2026-12-01 (Session 1, approved)
- **Verified:** user approval 2026-12-01.
- **Changes:** brief moved to `completed/`; Epic 02 box ticked; ADR INDEX implementation status for ADR-003 D6.
- **Next:** none. The real-device `openChat` check stays with backend E19-T11 and our E02-T08 device checks.
