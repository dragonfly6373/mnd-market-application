# Plan: Stall Profile Capabilities

**Status:** APPROVED (2026-11-25), with [ADR-008](../adr/008-stall-profile-capabilities.md). Sequence and gates only; the status of record is in [Epic 02](../tasks/02-buyer-journey.md).

## 1. Scope & References
- **Owner:** not assigned, and Claude Code
- **Parent Roadmap/Epic:** [tasks/README.md](../tasks/README.md); [Epic 02](../tasks/02-buyer-journey.md)
- **Objective:** the stall page tells buyers where a stall delivers, whether they can sit and eat there, and what the place looks like, on `buyer-web` and `buyer-zalo-app`.
- **Boundaries:** the stall page (J3) of both apps, `@mnd-market/ui`, and `@mnd-market/shared-logic` (`toStallProfile`, the stall mock). Backend changes are requested, never planned here (R14, R15). Upload and review screens belong to `mnd-admin-webapp`.
- **Source:** `.rules/input/StallProfile_Configuration.md`; mapping in [STALL_PROFILE_PROCESSING_SUMMARY](../specs/STALL_PROFILE_PROCESSING_SUMMARY.md)
- **Specs:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J3, §9, §12
- **ADRs:** [ADR-008](../adr/008-stall-profile-capabilities.md) D1–D6 (APPROVED 2026-11-25)
- **Backend Dependencies:**
  - Approved, not built: `GET /local-market/stalls/{stallId}` (backend E19-T04, ADR-051 D5). Every task here runs on the provisional stall mock until then.
  - R14: accepted as requested (backend ADR-062; E19-T14 after E19-T04, not built).
  - R15: accepted with changes (backend ADR-063; E19-T15, E19-T16, not built).
  - R17 `MARKET-REQ-2026-11-26-stall-photo-image-access.md`: answered by backend ADR-064 (2026-11-26): the photo route is public; built with E19-T16 (not started).

## 2. Dependency Graph & Critical Path

```text
E02-T03 stall page (approved) ── E02-T16 delivery-area badge (D1; no backend change)
                                   ├─ R14 accepted + its backend task ── E02-T17 dine-in and delivery note (D2)
                                   └─ R15 accepted (ADR-063) + R17 answered ── E02-T18 photo gallery and viewer (D3, D4)
```

- **No critical path into the phase 1 gate (E02-T08).** These tasks improve J3 but are not in the ADR-001 D1 success criteria. E02-T16 may run before or after E02-T08.
- **External gates:** E02-T17 and E02-T18 stay as checklist lines until their request is accepted. They then build against a provisional mock of the accepted shape (RULES §3) and close only once the backend task is built.
- **Parallel work:** E02-T17 and E02-T18 are independent of each other. E02-T16 touches the same header, so it goes first.

## 3. Work Breakdown Structure
### Current Phase: Stall profile additions
- [x] E02-T16: Delivery-area badge: "Giao trong <cluster name>" for a stall that self-delivers, on both apps (ADR-008 D1; SAD §4 J3). [Brief](../tasks/completed/E02-T16-delivery-area-badge.md).
- [x] E02-T17: Dine-in seating badge and the stall's delivery note on both apps (ADR-008 D2; after R14). [Brief](../tasks/completed/E02-T17-dine-in-and-delivery-note.md) (approved 2026-11-27, on the provisional mock).
- [x] E02-T18: Photo gallery under the stall header and a full-screen `<dialog>` viewer, in `@mnd-market/ui`, on both apps (ADR-008 D3, D4, D6; after R15). [Brief](../tasks/completed/E02-T18-stall-photo-gallery.md) (approved 2026-11-27, on the provisional mock).

## 4. Phase Verification Gates
- **Entry Criteria:**
  - ADR-008 and this plan approved.
  - E02-T03 approved (2026-11-23).
  - For E02-T17 and E02-T18: their request accepted in the backend `adr/INDEX.md`.
- **Exit Criteria:**
  - Each task's behaviour runs on both apps at 360 px and on desktop, axe clean with colour contrast, with unit tests in `ui` and `shared-logic`.
  - `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass.
  - E02-T18 also needs: keyboard and focus checks for the viewer; no layout shift from photos; images only from the backend's host; no added libraries.
  - No merchant phone, Zalo ID outside the query cache, or other personal data stored.

## 5. Decisions & Progress
- 2026-11-27: **Phase complete:** E02-T16, E02-T17 and E02-T18 approved; T17 and T18 on provisional mocks until backend E19-T14 and E19-T16. Remaining checks: the real profile fields once those are built, and `<dialog>` plus the photo host on a real Zalo client before E02-T08.
- 2026-11-26: **Close rule changed by the user:** E02-T17 and E02-T18 may close on the provisional stall mock, like the earlier Epic 02 tasks, instead of waiting for their backend task (§2, "External gates"). The switch to the real profile fields happens when backend E19-T04, E19-T14 (and for photos E19-T15, E19-T16) are built, and `toStallProfile()` is the only code to change. E02-T17 ready for review.
- 2026-11-26: R14 accepted (backend ADR-062), so E02-T17 can start behind a mock of its shape. R15 accepted with changes (ADR-063: `photos [{id, caption, url, width, height, sizes}]`, JPEG 800/1600). Its image route needs the storefront key, which an `<img>` cannot send, so R17 was written and E02-T18 waits for it. E02-T16 ready for review.
- 2026-11-25: Approved by the user, with ADR-008 and the SAD changes.
- 2026-11-25: Proposed from the intake of `input/StallProfile_Configuration.md` with the user's answers (dine-in information only; staff-approved photos). R14 and R15 written.
