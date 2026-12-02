# E05-T09 Align with the built variant → resource lookup (R35)

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [05-booking.md](../05-booking.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-019](../../adr/019-user-decisions-r26-r30.md) D1, D3, D4 (INDEX correction note, run 14); [ADR-017](../../adr/017-booking-client.md) D2–D4; Storefront SAD J11
- **Backend Contracts:** built: backend ADR-075 §5 / E17-T14, `BookingStorefrontController#bookableVariants`, `BookableVariantResource {variantId, resourceId, kind, durationMinutes}`; answer `MARKET-REQ-2026-12-02-booking-variant-resource-lookup.ANSWER.md` (in `processed/`). Verified by the backend worker, not merged.
- **Prerequisites:** E05-T02 (approved; host e2e passed at cee8e55)
- **Status:** backlog

## Objective
Replace the provisional lookup with the built one in `shared-logic/booking`, the mock and the specs of both apps: batches of at most 50 IDs, `400 invalidVariantIds`, `200 []`, `kind` mapped (`FACILITY`, `PRACTITIONER`, `SESSION`, other), provisional markers removed.

## Acceptance Criteria
- [ ] A menu of more than 50 variants is split into batches of 50 and merged; duplicates and blanks dropped; no call without IDs.
- [ ] `400 invalidVariantIds` and any failure leave every variant ordinary (ADR-019 D4); `200 []` means no bookable variant.
- [ ] `kind` mapped to a known value or "other"; the mock answers with the built values.
- [ ] Unit tests and e2e specs of both apps updated.
- [ ] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list`.
- [ ] No secrets or personal data.

## Implementation Steps
- [ ] Read the controller and DTO.
- [ ] Align adapter, hook, mock, tests, e2e comments.
- [ ] Final Epic 05 gate.

## Session Notes & Progress Ledger
