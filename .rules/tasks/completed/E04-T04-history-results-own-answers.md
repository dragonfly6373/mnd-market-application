# E04-T04 Answered history, shared results and my answers

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [04-post-delivery-surveys.md](../04-post-delivery-surveys.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-016](../../adr/016-post-delivery-surveys-client.md) D6, D10, D11, D13; [ADR-018](../../adr/018-backend-answers-2026-12-02.md) D7; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J10
- **Backend Contracts:** built `GET /me/feedback/surveys/answered`, `GET /me/feedback/surveys/{id}/results`, `GET|DELETE /feedback/survey-responses/mine` (backend E16-T13, T14); **provisional** `GET|DELETE /me/feedback/surveys/{id}/response` (R28, backend E16-T27: accepted, not built)
- **Prerequisites:** E04-T01..T03 (approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
On `/surveys` (both apps): the answered history with the owner's reply, "Xem kết quả" to `/surveys/:surveyId/results`, "Câu trả lời của tôi" by account (provisional), and "Xem câu trả lời của tôi" by receipt code with withdrawal. The results page shows aggregates only. The one-time receipt screen was built in E04-T03.

## Acceptance Criteria
- [x] History: name, answer day, the reply, paging (`Trang trước` / `Trang sau`), empty and failure states (`SurveyHistory.test.jsx` in both apps).
- [x] Results: NPS, CSAT, mean, distribution, featured answers; a suppressed question or result shows "Chưa đủ câu trả lời để hiển thị"; `404` shows "Chưa có kết quả để xem"; labels come from the survey definition; signed out asks to sign in.
- [x] Own answers by account (**provisional mock of E16-T27**): an identified response shows with labels and can be withdrawn behind a confirmation; `404` (confidential) says it needs the receipt code.
- [x] By receipt code: the code is sent once in `X-Survey-Receipt`, the field is cleared at once, the code is in no storage; the result can be withdrawn behind a confirmation; a wrong code says so.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (71 files, 718 tests), `yarn build`, `npx playwright test --list` (web 82 across two projects, Zalo 34).
- [x] Platform coverage: `surveys.spec.js` in both apps (answer, history, lookup by code; overflow and axe at 360 px); **host e2e passed at 5a6c4bd (orchestrator, 2026-12-02)**.
- [x] No secrets or personal data stored or logged.

## Implementation Steps
- [x] `shared-logic` `surveys/history.js` (`useAnsweredHistory`, `useSurveyResultsView`, `useOwnResponse`, `useReceiptLookup`, `describeAnswers`), `fetchOwnResponse`/`withdrawOwnResponse`/`toStoredResponse`, mock routes for E16-T27 marked PROVISIONAL.
- [x] `ui` `SurveyHistory.jsx` (`AnsweredSurveys`, `OwnAnswers`, `ReceiptLookup`, `SurveyResults`), styles; both apps' `SurveysPage`, `SurveyResultsPage`, route.
- [x] Tests and e2e; gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 9)
- **Verified:** lint, deps, vitest (71 files, 718 tests), build clean; `playwright test --list` web 82, Zalo 34. No browser: **the orchestrator runs the host e2e gate**.
- **References Consulted:** ADR-016, ADR-018 D7, the R28 request (`StoredSurveyResponse` without `receiptCode`), the built receipt controller shapes already in `surveys.js`.
- **Changes:** as the steps; `ui` gets no hook of shared-logic (check:deps): the apps render `OwnAnswers` through `renderOwn`.
- **Blockers/Decisions:** E16-T27 not built: the by-account read and withdrawal run on the mock only, so on the real backend they answer `404` and the buyer is told to use the receipt code (a safe degrade). confirmed by user decision 2026-12-03: the by-account response has the receipt's shape (R28 example). confirmed by user decision 2026-12-03: the receipt code is held in a ref while the lookup result is open, so the response can be withdrawn, and cleared on close, withdrawal or unmount (ADR-016 D11 says "used once and cleared"; a withdrawal needs it again). confirmed by user decision 2026-12-03: the history pages with previous/next buttons rather than an endless list. The results of a question show distribution values as the backend sends them (option codes), not option labels, because the results carry no labels.
- **Next:** E04-T05 (epic gate).

### 2026-12-02 (Session 3, host e2e fix, run 10)
- **Verified:** host e2e at `ef03cf6` (orchestrator): Mini App `surveys.spec.js` 4/4 pass; buyer-web two failures, both **spec** defects. (a) `getByRole('list', { name: 'Khảo sát' })` matches by case-insensitive substring, so after answering it also matched the answered-history list "Khảo sát đã trả lời" (which now holds the answered survey): 1 pending + 1 answered = 2 list items. Not an app or mock bug: the pending query is invalidated in `useSurveyMutations` (`onSettled`) and the mock drops the answered invitation; two new vitests in `apps/buyer-web/src/pages/SurveyAnswer.test.jsx` prove it (short and long survey: list → answer → receipt → "Về danh sách khảo sát" → one pending item, `/surveys/pending` read again). (b) the by-account read `GET /me/feedback/surveys/{id}/response` answers 404 for a confidential survey by the built contract (E16-T27); the spec's expected-404 rule now names that route, in both apps.
- **Changes:** `apps/buyer-web/e2e/surveys.spec.js` (`exact: true` on the count, expected-404 route), `apps/buyer-zalo-app/e2e/surveys.spec.js` (same count assertion added after the receipt, expected-404 route), `SurveyAnswer.test.jsx` (two tests). No app code changed.
- **Blockers/Decisions:** browsers cannot run here: **the orchestrator re-runs the host e2e gate**; the e2e criteria stay unticked until then.
- **Next:** host e2e re-run.

### 2026-12-02 (Session 4, run 11)
- **Verified:** host e2e passed at 5a6c4bd (orchestrator, 2026-12-02): Mini App 37/37, buyer-web 90/90 (full re-run). Two orchestrator spec fixes are in the tree: `ef03cf6` (survey scale radios checked by role) and `5a6c4bd` (cart-booking specs expect the no-active-cart 404 of `GET /carts/current`).
- **Next:** none; e2e criterion ticked.
