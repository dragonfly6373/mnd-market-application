# E04-T05 Epic gate (partial)

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [04-post-delivery-surveys.md](../04-post-delivery-surveys.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-016](../../adr/016-post-delivery-surveys-client.md) D11, D12; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D4, D7
- **Backend Contracts:** built backend E16-T25 (reasons, `field`), E16-T27 (own response by account) — both `approved (autopilot, 2026-12-02)` in the backend's `tasks/completed/`
- **Prerequisites:** E04-T01..T04 (approved)
- **Status:** approved (autopilot, 2026-12-02): **partial gate; the epic stays open**

## Objective
Align the survey client with the answered requests R28 and R29, compare the adapters with the built shapes, update the SAD rows. The epic is **not** archived: the host e2e of E04-T03 and E04-T04 is unconfirmed.

## Acceptance Criteria
- [x] R29 aligned: the mock sends `reason` (and `field` on an invalid answer) as the built E16-T25; `surveyProblem` reads `notFound`, `channelNotFound`, `channelClosed`, `answered`, `invalid`, `signInRequired`, `notIdentity`, `notInAudience`, `notRespondent` next to the earlier ones (`SurveyProblem.NOT_ELIGIBLE` is new); `invalidFields` marks the question or profile field a `400` names and opens its screen (`surveys.test.js`, `SurveyAnswer.test.jsx`).
- [x] R28 aligned: the by-account read and withdrawal match the built E16-T27 (`200` / `204`, identified only, `404` otherwise, `422` after close); the "provisional" marks are removed.
- [x] Adapters compared with the built DTOs: `SurveySubmissionRequest` (profile values, contact types `email|phone`, gender values, name max 100) and the refusal reasons of `SurveyResponseService` / `SurveyInvitationService`: match.
- [x] SAD §9 row and INDEX updated; README outcomes of R28, R29.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (71 files, 722 tests), `yarn build`.
- [x] Host e2e of E04-T03 and E04-T04 confirmed by the orchestrator (host e2e passed at 5a6c4bd (orchestrator, 2026-12-02)). Epic 04 archived.
- [ ] (carried, host-only) Real backend check on the host (mnd-dev rebuilt with E16-T25, E16-T27): **open, host-only**.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 9)
- **Verified:** as the criteria; the backend's built tasks and `SurveyRefusals` read in `/mnd-store-api` (read-only).
- **Blockers/Decisions:** confirmed by user decision 2026-12-03: wording "Bạn không thuộc đối tượng của khảo sát này." for `notInAudience` and `notRespondent`. A `404` on the by-account read is shown as "needs the receipt code", which is also what a withdrawn or missing response gives (the backend does not tell them apart). ADR-018 D4 and D7 ("authorized, not built") are out of date; ADR-018 stays unchanged and the INDEX carries the correction note.
- **Next:** the orchestrator's host e2e of E04-T03 and E04-T04, then archive the epic.
