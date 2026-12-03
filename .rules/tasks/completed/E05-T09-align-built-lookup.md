# E05-T09 Align with the built variant → resource lookup (R35)

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [05-booking.md](05-booking.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-019](../../adr/019-user-decisions-r26-r30.md) D1, D3, D4 (INDEX correction note, run 14); [ADR-017](../../adr/017-booking-client.md) D2–D4; Storefront SAD J11
- **Backend Contracts:** built: backend ADR-075 §5 / E17-T14, `BookingStorefrontController#bookableVariants`, `BookableVariantResource {variantId, resourceId, kind, durationMinutes}`; answer `MARKET-REQ-2026-12-02-booking-variant-resource-lookup.ANSWER.md` (in `processed/`). Verified by the backend worker, not merged.
- **Prerequisites:** E05-T02 (approved; host e2e passed at cee8e55)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
Replace the provisional lookup with the built one in `shared-logic/booking`, the mock and the specs of both apps: batches of at most 50 IDs, `400 invalidVariantIds`, `200 []`, `kind` mapped (`FACILITY`, `PRACTITIONER`, `SESSION`, other), provisional markers removed.

## Acceptance Criteria
- [x] A menu of more than 50 variants is split into batches of 50 and merged; duplicates and blanks dropped; no call without IDs.
- [x] `400 invalidVariantIds` and any failure leave every variant ordinary (ADR-019 D4); `200 []` means no bookable variant.
- [x] `kind` mapped to a known value or "other"; the mock answers with the built values.
- [x] Unit tests and e2e specs of both apps updated.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list`.
- [x] No secrets or personal data.

## Implementation Steps
- [x] Read the controller and DTO.
- [x] Align adapter, hook, mock, tests, e2e comments.
- [x] Final Epic 05 gate.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 14)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn vitest run --maxWorkers=2` 80 files, 816 tests; `yarn build` OK; `npx playwright test --list`: buyer-web 94, buyer-zalo-app 39 (MemAvailable 3.9 GiB). E2E not run (host only): the specs of both apps changed in comments only, the request count and the court stay as before, so the host re-run at cee8e55 still describes them.
- **References Consulted:** backend `BookingStorefrontController#bookableVariants`, `BookableVariantResource`, R35 `.ANSWER.md`.
- **Changes:** `shared-logic/booking/booking.js` (`fetchVariantResources` splits into batches of 50 and merges; `ResourceKind`, `toResourceKind`; markers removed), `index.js`, `mocks/booking.mock.js` (`kind: FACILITY`, unreachable channel `200 []`, 51 IDs `400 invalidVariantIds`), marker comments in mocks, both `StallPage.jsx`, both stall-booking tests and slot-picker specs; tests in `booking.test.js`; INDEX correction note.
- **Blockers/Decisions:** `400 invalidVariantIds` cannot come from this client (blank lists are never sent, batches are at most 50); if it did, it is a failure and every variant stays ordinary (ADR-019 D4). ASSUMPTION: an unknown `kind` is read as `other` and the variant stays bookable (`packages/shared-logic/src/booking/booking.js`, `toResourceKind`). `Cache-Control` is the backend's; the client keeps its own 60 s `staleTime`.
- **Next:** final Epic 05 gate.

### 2026-12-03 (Session 2, autopilot run 15: host evidence)
- **Verified (host, orchestrator, at `e05caf1`):** `yarn lint` OK; vitest 816/816; host e2e buyer-web 94/94, buyer-zalo-app 39/39. Run 14 merged: `main` = `sandbox/main` = `e05caf1`. Backend R35 (E17-T14) is merged in backend `main` `784fff2` (host test-postgres 2931/0).
