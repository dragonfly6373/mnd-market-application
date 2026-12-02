# E04-T01 Survey adapters and mocks

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [04-post-delivery-surveys.md](../04-post-delivery-surveys.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-016](../../adr/016-post-delivery-surveys-client.md) D4–D7, D12, D13; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J10, §9
- **Backend Contracts:** built `MySurveyController`, `SurveyController`, `SurveyReceiptController`, `SurveySharedResultsController`, `SurveyShowIfs` (backend E16-T08, T13, T14); not built: E16-T25 (refusal `reason`s, R29), E16-T27 (own response by account, R28)
- **Prerequisites:** none in the storefront (Epic 02 phase B approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
`packages/shared-logic/src/surveys/`: read adapters (pending, respondent survey, answered, shared results, receipt read), the `showIf` evaluator and answer validation (pure), the submission builder, refusal mapping, query keys and hooks; `mocks/surveys.mock.js`. Exclusions: screens (E04-T02..T04).

## Acceptance Criteria
- [x] Adapters read the built DTO keys defensively (unusable rows dropped, nulls, a missing `complete` reads as incomplete); the aggregates are never derived on the client (`surveys.test.js`).
- [x] `conditionHolds` implements the built grammar (`eq`, `in`, `lte`, `gte`, `answered`, `all`, `any`; an unanswered question is false, `answered` too; an unknown op shows the question and is reported); a hidden question hides its dependants and is dropped from the wire answers.
- [x] `validateAnswers` (per page or whole) and `buildSubmission` (version and notice hash as read, only collected profile fields, `contactRequested` only in `identified` mode, `religionConsent` with a religion, `locationSource: "manual"`).
- [x] The mock follows the built refusals (no `reason` yet) and the one-time receipt code; own-response-by-account is not mocked (not built).
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`.
- [x] No secrets or personal data stored or logged; the receipt code only travels in the `X-Survey-Receipt` header.

## Implementation Steps
- [x] Read the built DTOs and `SurveyShowIfs`.
- [x] Implement the module, the mock and 17 tests.
- [x] Run the gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 8)
- **Verified:** vitest, lint, deps, build clean (see the E04-T02 ledger for the final counts); MemAvailable 5.9 GiB.
- **References Consulted:** the built survey DTOs and controllers under `mnd-store-api/.../modules/feedback`, ADR-016, ADR-018.
- **Changes:** `surveys/surveys.js`, `surveys/surveys.test.js`, `mocks/surveys.mock.js`, exports in `index.js` and `mocks/index.js`.
- **Blockers/Decisions:** the respondent view's `label` is a plain string (built `RespondentSurveyResponse`), as the plan says. The refusal reason names (`versionChanged`, `duplicate`, `minor`, …) are ADR-016 D12's expectation of E16-T25, not a built contract; the status mapping is the fallback. Hooks `useSurvey` disable refetch on focus so a refetch cannot reset a form.
- **Next:** E04-T02.
