# E04-T03 Answering form

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [04-post-delivery-surveys.md](../04-post-delivery-surveys.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-016](../../adr/016-post-delivery-surveys-client.md) D2, D4–D7, D9, D12, D13; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D4; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J10
- **Backend Contracts:** built `GET /feedback/surveys/{id}`, `POST /feedback/surveys/{id}/responses` (backend E16-T13); survey `reason`s (E16-T25) not built, read first when present
- **Prerequisites:** E04-T01, E04-T02 (approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
`/surveys/:surveyId?invitation=` in both apps: one screen per survey page, required questions, every question type, `showIf` conditions, the collection notice with the profile fields, refusals, the thanks with the one-time receipt code; the card "Khảo sát về đơn này" on a delivered order's page; the "Trả lời" link of the pending list lands on the form. Exclusions: the answered history, results and "my answers by receipt" (E04-T04).

## Acceptance Criteria
- [x] Pages and conditions: a screen per page that still has a shown question; a hidden question is neither required nor sent; a changed condition drops the stored answer (`answering.test.js`, `SurveyAnswer.test.jsx` in both apps).
- [x] Required questions block "Tiếp" with a message; the profile fields are optional unless `required`; a religion needs its own consent; `time` is never asked.
- [x] Submission sends `surveyVersion`, `noticeHash`, `invitationId`, the wire answers, `profile` only for collected fields, `contactRequested` only when ticked in `identified` mode, one `Idempotency-Key` per attempt (kept across an offline retry).
- [x] The receipt code is shown once with a copy button and is not in `localStorage` or `sessionStorage`; a `confidential` survey says it is the only way back.
- [x] Refusals: `409` reloads the survey and keeps the typed answers with a notice; `422` says the survey ended; closed survey shows "Khảo sát đã kết thúc"; not found; sign-in gate returns to the same survey and invitation.
- [x] Leaving with typed answers asks first (router blocker and `beforeunload`; ADR-016 D9).
- [x] The order page shows the card for a delivered order with a pending survey, and not otherwise; the pending list's "Trả lời" lands on the form.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (69 files, 699 tests), `yarn build`, `npx playwright test --list` (web 80 across two projects, Zalo 33).
- [x] Platform coverage: `surveys.spec.js` in both apps (answer end to end, the order card; overflow and axe at 360 px); **host e2e passed at 5a6c4bd (orchestrator, 2026-12-02)**.
- [x] No secrets or personal data stored or logged (answers, profile and receipt live in component state only).

## Implementation Steps
- [x] Read ADR-016, E04-T01 adapters and mock, the order pages.
- [x] `shared-logic/src/surveys/answering.js` (steps, profile check, `useSurveyAnswering`, `useOrderSurvey`, `surveyPath`); `ui` `SurveyForm`, `SurveyReceipt`, `SurveyOrderCard`, styles; both apps' `SurveyAnswerPage`, route, `use-leave-guard.js`, order-page card; tests; e2e.
- [x] Run the gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 9)
- **Verified:** lint, deps, vitest (69 files, 699 tests), build clean; `playwright test --list` web 80, Zalo 33; MemAvailable 6.2 GiB. No browser: **the orchestrator runs the host e2e gate**.
- **References Consulted:** ADR-016, ADR-018, the built `SurveySubmissionRequest` (profile values: gender `female|male|other|prefer_not_to_say`, contact type `email|phone`, name max 100).
- **Changes:** see Implementation Steps; `surveyPath` moved from `SurveysPage` to shared-logic.
- **Blockers/Decisions:** the receipt screen (epic text put it in E04-T04) is built here because a submission needs an outcome; E04-T04 keeps the history, results and "my answers by receipt". confirmed by user decision 2026-12-03: the profile screen is one step placed by `profilePlacement` (`first` or `last`), and the collection notice appears on it (or on the last question screen when no profile field is asked). confirmed by user decision 2026-12-03: "Về bạn" is the profile step heading; gender choices are labelled Nữ, Nam, Khác, Không muốn nói; contact types Email and Số điện thoại. The step count changes as conditions show or hide pages. Refusal `reason`s (E16-T25) are not built: `409` is worded "changed or already answered" until then.
- **Next:** E04-T04.

### 2026-12-02 (Session 3, host e2e fix, run 10)
- **Verified:** host e2e at `ef03cf6` (orchestrator): Mini App `surveys.spec.js` 4/4 pass; buyer-web two failures, both **spec** defects. (a) `getByRole('list', { name: 'Khảo sát' })` matches by case-insensitive substring, so after answering it also matched the answered-history list "Khảo sát đã trả lời" (which now holds the answered survey): 1 pending + 1 answered = 2 list items. Not an app or mock bug: the pending query is invalidated in `useSurveyMutations` (`onSettled`) and the mock drops the answered invitation; two new vitests in `apps/buyer-web/src/pages/SurveyAnswer.test.jsx` prove it (short and long survey: list → answer → receipt → "Về danh sách khảo sát" → one pending item, `/surveys/pending` read again). (b) the by-account read `GET /me/feedback/surveys/{id}/response` answers 404 for a confidential survey by the built contract (E16-T27); the spec's expected-404 rule now names that route, in both apps.
- **Changes:** `apps/buyer-web/e2e/surveys.spec.js` (`exact: true` on the count, expected-404 route), `apps/buyer-zalo-app/e2e/surveys.spec.js` (same count assertion added after the receipt, expected-404 route), `SurveyAnswer.test.jsx` (two tests). No app code changed.
- **Blockers/Decisions:** browsers cannot run here: **the orchestrator re-runs the host e2e gate**; the e2e criteria stay unticked until then.
- **Next:** host e2e re-run.

### 2026-12-02 (Session 4, run 11)
- **Verified:** host e2e passed at 5a6c4bd (orchestrator, 2026-12-02): Mini App 37/37, buyer-web 90/90 (full re-run). Two orchestrator spec fixes are in the tree: `ef03cf6` (survey scale radios checked by role) and `5a6c4bd` (cart-booking specs expect the no-active-cart 404 of `GET /carts/current`).
- **Next:** none; e2e criterion ticked.
