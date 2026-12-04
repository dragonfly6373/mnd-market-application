# E13-T06 C1 first-in-line waitlist hold

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/13-deferred-buyer-features.md](../13-deferred-buyer-features.md); master index `tasks/README.md`
- **Specs & ADRs:** [ADR-035](../../adr/035-deferred-buyer-features.md) D6 (amends ADR-023 P4, §3); Q1 (hold duration) open
- **Backend Contracts:** `MARKET-REQ-2026-12-04-waitlist-first-in-line-hold` (R46): offer, hold, claim route, reasons (built by the store, answer `STORE-ANSWER-2026-12-04-*`, run 50)
- **Prerequisites:** the store answer is built (see Backend Contracts); done
- **Status:** approved (autopilot, 2026-12-04, run 38)

## Objective
An `OFFERED` entry shows "Có chỗ rồi", a countdown to `holdExpiresAt` and a "Đặt ngay" action that claims the hold and goes to the cart; an expired entry is explained. P4 option A copy stays for `NOTIFIED`. Both apps.

## Acceptance Criteria
- [x] Countdown, claim, `waitlistOfferExpired` and `waitlistNotOffered` wording
- [x] The duration is the store's `holdExpiresAt`; no value in code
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
- **Blockers/Decisions:** Blocked on R46 and on the user's answer to Q1.
- **Next:** when the store answers the request, activate this brief.

### 2026-12-04 (Session 1, run 38)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`) 330 passed (36 files: all of `packages/ui`, shared-logic `booking` and `stalls`, `Bookings`, `BookingLifecycle`, `StallWaitlist` of both apps); `playwright test --list` booking-lifecycle.spec.js 12 (web), 6 (Mini App). e2e not run (host only). Full suite: not run (scoped per testing plan).
- **References Consulted:** `STORE-ANSWER-2026-12-04-waitlist-first-in-line-hold.md` (R46), `DECISION-2026-12-04-store-run50-answers.md`, store `WaitlistView` (it now sends `title` and `storeId`).
- **Changes:** `isOfferLive`, `isOfferLapsed`, `useWaitlist().lapsed`, `useWaitlistOffer` (stall by store, its menu, the booking lookup to find the variant of the entry's resource, then the ordinary add-to-cart with `quantity` and `slotId`); labels OFFERED "Có chỗ giữ cho bạn", EXPIRED "Đã hết hạn giữ chỗ"; UI `WaitlistSection` ("Có chỗ giữ cho bạn đến HH:mm, còn mm:ss", `renderOfferAction`, read-only expired rows); both `BookingsPage` ("Đặt ngay" then the cart; the stall link stays while the variant is not found); mock entries carry `title`/`storeId` and the ledger has `offer`/`expire` hooks; unit, page and e2e specs.
- **Blockers/Decisions:** CONFIRMED by user decision 2026-12-04: no claim route (the offer converts on add-to-cart), several entries can be offered at once, the offer message text stays, hold duration is the store's `holdExpiresAt` (default 15 minutes, no value in code). Limitation: the entry has no variant ID, so the variant is found on the first page of the stall menu; otherwise the buyer gets the stall link. The mock does not run the store's queue or convert offers (e2e stubs the waitlist read).
- **Next:** host e2e.
