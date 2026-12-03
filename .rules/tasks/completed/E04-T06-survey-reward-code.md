# E04-T06 Survey Reward Code

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** `sandbox/main`
- **Parent Epic:** [04-post-delivery-surveys.md](04-post-delivery-surveys.md) (archived; this task is a follow-up added 2026-12-03); master index [README](../README.md)
- **Specs & ADRs:** [ADR-020](../../adr/020-survey-reward-code-client.md) D1–D5; [ADR-016](../../adr/016-post-delivery-surveys-client.md) D6, D10, D13; Storefront SAD §4 J10
- **Backend Contracts:** built, read in the backend `sandbox/main` code: backend ADR-037 D9 and §6, E16-T20, E05-T08: `SurveyNotice` (`reward` item), `StoredSurveyResponse.reward`, `AnsweredSurvey.reward`, `SurveyRewardView(code)`
- **Prerequisites:** E04-T05 (approved)
- **Status:** approved (autopilot, 2026-12-03)

## Objective
Show the survey reward in both apps: the notice line before answering, the code on the receipt with copy and a pending state, the code on the answered list, a single re-read for a pending code, and "no reward" for an absent `reward`. Shared logic in `shared-logic/surveys`, presentation in `ui`. Excludes checkout changes (ADR-020 D5).

## Acceptance Criteria
- [x] `toReward`, the receipt and answered rows carry `reward`; absent means none (unit tests).
- [x] The reward line shows once on the first screen, not in the notice list there (page tests, both apps).
- [x] The receipt shows the pending line, then the code after one re-read; copy works; a failed re-read keeps the pending state (page tests).
- [x] The answered list shows the code or the pending line with a re-read button; a survey with no reward shows nothing (page tests).
- [x] Mock of the backend shape (`sv_mock_reward`) and e2e specs for both apps written (`npx playwright test --list`: buyer-web 96 (two projects), buyer-zalo-app 40).
- [x] Host e2e of the two new specs: PASSED on host e2e at e530531 (orchestrator 2026-12-03).
- [x] Gates: `yarn lint`, `yarn check:deps`; scoped vitest. Full vitest and `yarn build`: see the ledger.
- [x] No secrets or personal data; the code is not logged or stored.

## Implementation Steps
- [x] Read the backend DTOs and service.
- [x] Adapter, hook, UI, mock, tests, e2e.
- [x] ADR-020, INDEX, QUICK-REFERENCE, SAD row, README.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 15)
- **Verified:** see the final entry below.
- **References Consulted:** backend `SurveyNotice`, `SurveyRewardView`, `StoredSurveyResponse`, `AnsweredSurveyList`, `SurveyResponseService` (lines 336–340, 537–556, 1101), E16-T20 brief (ASSUMPTIONS 1–7).
- **Changes:** `shared-logic/surveys/surveys.js` (`toReward`, `rewardNoticeItem`), `answering.js` (`reward`, `checkReward`), `history.js` (`isFetching`), `mocks/surveys.mock.js` (`sv_mock_reward`, `MOCK_REWARD_CODE`), `ui/RewardCode.jsx`, `SurveyForm.jsx`, `SurveyHistory.jsx`, `_survey.scss`, page tests of both apps, e2e specs of both apps.
- **Blockers/Decisions:** backend sets `reward` on the submission response and the answered list only, not on the own-response reads (deferred, ADR-020 §2). No promotion-code field in checkout (ADR-020 §3).
- **Verified (final):** `yarn lint` clean; `yarn check:deps` OK; scoped vitest passed: shared-logic surveys 32, SurveyAnswer pages of both apps 32 (incl. the new reward tests), SurveyHistory pages of both apps and ui `SurveyList` 27; `npx playwright test --list`: buyer-web 96 (two projects), buyer-zalo-app 40. **DEFERRED: full vitest and `yarn build` (resource check: MemAvailable=1.4–1.7 GiB, swap exhausted).** E2E is host only: the two new specs are written and unconfirmed.
- **Next:** host gate (full vitest, build, e2e of the reward specs).

### 2026-12-03 (host gate, autopilot run 16)
- **Verified:** PASSED on host e2e at e530531, orchestrator 2026-12-03: buyer-web 96/96, buyer-zalo-app 40/40. `main` = `sandbox/main` = `e530531`.
