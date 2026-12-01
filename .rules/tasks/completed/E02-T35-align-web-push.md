# E02-T35 Align Web Push with the built channel

## Metadata
- **Owner:** not assigned, and Claude Code (autopilot run 2, 2026-12-01)
- **Branch:** sandbox/main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md) D7; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §3, §4 J7, §9, §12
- **Backend Contracts:** backend ADR-050 D4–D6; built `WebPushController`, `PushSubscriptionService`, `WebPushConfig`, `WebPushSender`, `WebPushTemplates`, `OrderBuyerNotifier` (backend E15-T04, E15-T08, E08-T16); System SAD §11; answers R22
- **Prerequisites:** E02-T12 (approved); backend E15-T08 and E08-T16 built on the backend `sandbox/main`
- **Status:** approved (autopilot, 2026-12-01)

## Objective
Replace E02-T12's provisional shapes with the built contract: the channel-off answer, the subscription responses, the idempotent-POST unsubscribe, and the push payload read by `sw.js`. Excluded: a real push service and a real browser (host-only), the Zalo channel (deferred, backend ADR-050 D7).

## Acceptance Criteria
- [x] The channel off (`503`) shows "not available", as a `404` (a build without the route) does; any other failure still fails (test)
- [x] Registering twice returns the same ID; removing twice is fine; turning off posts, then deletes, then unsubscribes the browser (tests)
- [x] Turning off with an endpoint that is another buyer's (`409`) removes only the browser subscription; another failure keeps it (test)
- [x] `sw.js` shows the built payload (`title.vi`, `body.vi`, `data.displayId`, `data.path`), opens only `/orders/<id>`, and ignores the old flat keys and any extra field (tests)
- [x] The mock answers the built shapes (`503`, `201 {id, createdAt}`, `400` with `VALIDATION_ERROR`)
- [x] Platform coverage: `buyer-web` only; the Mini App has no push
- [x] `yarn lint`, `yarn test` pass; the rest at the end of the batch
- [x] The endpoint, keys and subscription ID are never logged or stored (unchanged; the ID is not kept at all)

## Implementation Steps
- [x] Read the built controller, service, config, sender, templates and notifier, and R22
- [x] Hypothesis: routes match; bodies, the off answer and the payload differ. Check: compare each assumption in R22 with the code. Found: `503`, flat payload, `409` cases
- [x] Fix `web-push.js`, the mock, `sw.js`; add tests; update SAD; delete R22

## Session Notes & Progress Ledger
### 2026-12-01 (Session 1)
- **Verified:** `yarn vitest run packages/shared-logic/src/notifications apps/buyer-web/src/platform apps/buyer-web/src/pages/Notifications.test.jsx`: 19 passed; `yarn lint` clean. Full run in the final gate of the batch.
- **References Consulted:** the backend files above; `CorsConfigurationSourceConfiguration` (`X-API-Key` and `X-Cart-Token` allowed for every route).
- **Changes:** `web-push.js` (new `turnOffPush`), `notifications.mock.js`, `sw.js`, `index.js`, tests, SAD, roadmap; R22 file deleted.
- **Blockers/Decisions:** ASSUMPTION: the notification shows the backend's Vietnamese text and appends the order's display ID ("Mã đơn #1007."), instead of E02-T12's own wording table. The backend's English text is unused (no locale switch in the storefront). Needs a customer profile first (`409` otherwise): the page shows a generic failure; sign-in already creates the customer (`POST /me/customer`), so it should not happen.
- **Next:** continue with Phase C tasks that are unblocked.
