# E13-T03 A3 return-window countdown

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D3 (amends ADR-029 §2, D2)
- **Backend Contracts:** `MARKET-REQ-2026-12-04-order-return-window-end` (R43): `deliveredAt`, `returnWindowEndsAt` on `GET /me/orders/{orderId}` (built by the store, answer `STORE-ANSWER-2026-12-04-*`, run 50)
- **Prerequisites:** the store answer is built (see Backend Contracts); done
- **Status:** approved (autopilot, 2026-12-04, run 38)

## Objective
On the order page, "Còn N ngày để yêu cầu trả hàng" (hours on the last day) counts down to `returnWindowEndsAt`, the request form is hidden once it passes and the order is re-read; the 7-day sentence of ADR-029 D2 stays when the field is null. Both apps. Exclusion: any client-side window rule.

## Acceptance Criteria
- [x] Countdown wording and rounding, in unit tests with a fake clock
- [x] The form hides when the instant passes; a `409 returnWindowClosed` is still worded from `reason`
- [x] Both apps, phone width, axe (stubbed spec)
- [x] Required lint, check:deps, scoped vitest, build and `playwright test --list` gates
- [x] No secrets or unmasked personal data in code, bundles, logs or storage

## Implementation Steps
- [x] Read the store's answer and the built contract (RULES §3); do not build before it exists
- [x] Add the fields to the mock only as built, then the shared-logic read, the UI and both apps
- [x] Run the gates and update ADR-035 status, the SAD and the inventory

## Session Notes & Progress Ledger
### 2026-12-04 (Session 0, run 37)
- **Verified:** store code read (`mnd-store-api` `sandbox/main`): the contract above does not exist yet.
- **Blockers/Decisions:** The mock gains the two fields only after the store builds them (mirroring the built contract).
- **Next:** when the store answers the request, activate this brief.

### 2026-12-04 (Session 1, run 38)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`) 188 passed (10 files: `Returns`, `orders`, `utils`, api-client, `OrderReturns` and `Orders` of both apps); `playwright test --list` returns.spec.js 6 (web) and 3 (Mini App). e2e not run (host only). Full suite: not run (scoped per testing plan).
- **References Consulted:** `STORE-ANSWER-2026-12-04-order-return-window-end.md` (R43), ADR-035 D3.
- **Changes:** `toOrder` reads `deliveredAt` and `returnWindowEndsAt`; `utils/countdown.js` (`remainingMs`, `formatDaysHoursLeft`, `formatClockLeft`, `useNow`); `returnWindow`, `canRequestReturn(order, now)`, `useReturnWindow` (re-reads the order once when the window passes); `OrderReturns` prop `window`; both `OrderDetailPage`; order mock gains the two keys (relative to the mock boot clock, `order_mock_past_9` closed); unit and e2e specs updated (the closed order now shows the closed text instead of a 409).
- **Blockers/Decisions:** CONFIRMED by user decision 2026-12-04: the 7-day window stays one global rule (store ADR-096 D4). The mock's 409 for past_9 stays for a stale client.
- **Next:** host e2e.
