# E04-T02 Pending list and dismissal

## Metadata
- **Owner:** not assigned and autopilot (`sandbox-autopilot`)
- **Branch:** `sandbox/main`
- **Parent Epic:** [04-post-delivery-surveys.md](../04-post-delivery-surveys.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-016](../../adr/016-post-delivery-surveys-client.md) D2, D3, D8, D13; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J10
- **Backend Contracts:** built `GET /me/feedback/surveys/pending`, `POST /me/feedback/survey-invitations/{id}/dismissal` (backend E16-T08, T14)
- **Prerequisites:** E04-T01 (approved)
- **Status:** approved (autopilot, 2026-12-02), e2e criterion open

## Objective
`/surveys` ("Khảo sát") in both apps: the pending invitations with the stall's name and expiry, "Bỏ qua" behind a confirmation, account-menu entries, and a signed-out state. Exclusions: the answering page (E04-T03), the answered history (E04-T04), the "Khảo sát về đơn này" card on the order page (moves to E04-T03, because its link needs the answering route).

## Acceptance Criteria
- [x] The list reads `GET /me/feedback/surveys/pending` only when signed in; each item shows the survey name, the stall (looked up by `storeId`), the expiry day; `complete: false` shows "Chưa tải đủ danh sách khảo sát" with "Thử lại"; an always-on survey has no skip (`SurveyList.test.jsx`, `Surveys.test.jsx` in both apps).
- [x] "Bỏ qua" asks first ("Giữ lại" leaves it), posts the dismissal and refreshes the list; `409` or `422` says the survey was answered or expired and refreshes.
- [x] States: loading, empty ("Bạn chưa có khảo sát nào"), failure with retry, signed out ("Đăng nhập để xem khảo sát", returning to `/surveys`).
- [ ] Platform coverage: `surveys.spec.js` in both apps (sign in without a reload, list, skip, account menu; overflow and axe at 360 px); **host-only, not run here: open until the orchestrator confirms**.
- [x] Gates: `yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2` (66 files, 669 tests), `yarn build`, `npx playwright test --list` (web 76, Zalo 31).
- [x] No secrets or personal data stored or logged.

## Implementation Steps
- [x] Read E04-T01 and the orders page of both apps.
- [x] Implement `usePendingSurveyList`, `SurveyList`, styles, `SurveysPage`, routes, menu entries, the `clipboard-text-outline` icon, tests and e2e.
- [x] Run the gates.

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 8)
- **Verified:** lint, deps, vitest (66 files, 669 tests), build clean; `playwright test --list` web 76, Zalo 31; MemAvailable 5.9 GiB. No browser: **the orchestrator runs the host e2e gate**.
- **References Consulted:** ADR-016, the built `MySurveyController`, the orders pages.
- **Changes:** `shared-logic` `usePendingSurveyList`; `ui` `SurveyList.jsx`, `_survey.scss`; both apps' `SurveysPage.jsx`, `routes.jsx`, `AppLayout.jsx` (menu entry "Khảo sát"); icon list; tests; `e2e/surveys.spec.js`.
- **Blockers/Decisions:** the "Trả lời" link points to `/surveys/:surveyId?invitation=…`, which E04-T03 builds; until then it lands on the not-found page (a known gap between two approved tasks). ASSUMPTION (needs user confirmation): the Mini App reaches the page from its account menu ("Khảo sát"), not from the orders page (ADR-016 D2 says "reachable from the orders page"; the menu is the existing pattern there). The order's display ID is not shown on an item (it would need one order read per item; the stall and expiry are shown).
- **Next:** E04-T03 (not started: the run's limit of four implementation tasks was reached).
