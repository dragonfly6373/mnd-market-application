# E02-T12 Order notifications by Web Push

## Metadata
- **Owner:** not assigned, and Claude Code (autopilot)
- **Branch:** sandbox/main (the brief's usual `main` is not touched in this run)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md) D7; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §3, §4 J7, §12
- **Backend Contracts:** [backend ADR-050](../../backend-api/adr/050-buyer-order-status-notifications.md) D4–D6 (accepted, **not built**: E15-T04, E15-T08, E08-T16 not started). Response bodies undocumented: `/contracts/backend-requests/MARKET-REQ-2026-12-01-web-push-response-bodies.md` (R22).
- **Prerequisites:** E02-T05 (web sign-in), E02-T10 (orders), approved.
- **Status:** approved (autopilot, 2026-12-01)

## Objective
`buyer-web` only: `/notifications` ("Thông báo đơn hàng", in the account menu) with a button to turn Web Push on or off for this browser and a checkbox for the buyer's opt-out on every device; `public/sw.js` shows the notification and opens `/orders/{id}` on a tap; shared-logic adapters and a provisional mock.
**Exclusions:** the Mini App (ADR-003 D7); the Zalo channel; marketing or stall-staff notifications; the real push round trip (needs the built backend and a real browser).

## Acceptance Criteria
- [x] The permission prompt appears only on the button click, never on load (page test)
- [x] Turn on: key → browser subscribe → `POST /me/push-subscriptions` with only endpoint and keys; turn off: `DELETE` and the browser unsubscribe (page tests, adapter test)
- [x] Denied permission, no browser support, declined prompt, channel off, signed out: each has its own state (page tests)
- [x] The opt-out saves through `PUT /me/notification-preferences` (page test)
- [x] The worker shows no payload field except the display ID and event, opens only `/orders/<id>` of this origin, and survives an unreadable payload (worker test)
- [x] Endpoint, keys and subscription ID are not logged, stored, or in a query key; the ID is never stored (code review of the diff; the mock key is absent from the built bundles)
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build` pass
- [ ] Phone-width browser check and `yarn test:e2e`: **skipped, no Playwright browsers in this sandbox**; to run on the host
- [ ] A real push round trip against the built backend: **host-only blocker** (backend E15-T04, E15-T08, E08-T16)

## Implementation Steps
- [x] Read ADR-003 D7, backend ADR-050, the System SAD §11, and the nearest code (orders, mocks, layout)
- [x] Hypothesis: browser half in `buyer-web/platform`, backend half and mock in shared-logic, a presentational `PushSettings` in `ui`. Check: page tests with a fake browser. Confirmed.
- [x] Implement, run gates

## Session Notes & Progress Ledger
### 2026-12-01 (Session 1, autopilot)
- **Verified:** `yarn install --frozen-lockfile`; `yarn lint` clean; `yarn check:deps` "Dependency direction OK."; `yarn test` 55 files, 514/514 (was 51 files, 475 at E02-T11 close; the later E02-T15 count is not re-derived); `yarn build` both apps, `dist/sw.js` present; grep of `dist` and `www` for the mock key and `psub_`: no match. `yarn test:e2e` skipped (no Playwright browsers).
- **References Consulted:** ADR-003 D7; backend ADR-050; System SAD §11; `orders.js`, `orders.mock.js`, `AppLayout.jsx`.
- **Changes:** `shared-logic/src/notifications/web-push.js` (+test), `mocks/notifications.mock.js`; `ui` `PushSettings` and styles; `buyer-web` `platform/web-push.js`, `NotificationsPage.jsx` (+test), `public/sw.js` (+test), route, account-menu link; `bell-outline` and `bell-off-outline` icons; SAD rows; R22.
- **Blockers/Decisions (ASSUMPTIONS to confirm):** all response bodies are provisional (R22): `{publicKey}`, `{id}`, `{channels:[{channel,optedOut}]}`, a channel-off key route answering `404`, and the push payload keys `{event, displayId, buyerStatus, path}`. The subscription ID is not stored: turn-off repeats the idempotent `POST` to recover it (ADR-050 D4). The worker's notification text is a fixed Vietnamese sentence per event (the five events of ADR-050 D1), not `buyerStatus`. Turning on lifts an earlier opt-out. No new ADR (ADR-003 D7 already decides this).
- **Next:** when backend E15-T04/T08 and E08-T16 are built: align the bodies to the answer to R22, run the round trip on a real browser.
