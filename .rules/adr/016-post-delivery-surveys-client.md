# ADR-016: Post-Delivery Surveys in the Storefront

**Status:** APPROVED (autopilot, 2026-12-02). D1 is the user's decision; D2–D13 are autopilot design choices, and the product choices among them are marked confirmed by user decision 2026-12-03.
**Date:** 2026-12-02
**Scope:** The buyer's side of the backend's built survey engine: the pending invitations, answering a survey (pages, required questions, show conditions, profile fields and the collection notice), dismissing an invitation, the answered history, and the results the backend shares with respondents.
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J10, §9; [plan](../plans/buyer-feedback-booking-plan.md) §4
**Related ADRs:** ADR-001 D5, D9; ADR-015 D2
**Backend records relied on:** [Feedback SAD](../backend-api/specs/02-11_SAD_Feedback_Management.md) §11, §12; backend ADR-035 D4, D10, D13, D15; ADR-037 D1, D4; the built `MySurveyController`, `SurveyController`, `SurveyReceiptController`, `SurveySharedResultsController` (backend E16-T08, T13, T14).
**Backend requests:** R28 own response by account (`MARKET-REQ-2026-12-02-own-survey-response-by-account.md`, moved to `/contracts/backend-requests/processed/`), R29 refusal reasons (`MARKET-REQ-2026-12-02-survey-refusal-reasons.md`, moved to `/contracts/backend-requests/processed/`)
**Tasks:** [Epic 04](../tasks/completed/04-post-delivery-surveys.md)

---

## 1. Problem

The backend creates a survey invitation when an order is delivered and lists the surveys that wait for a buyer. The storefront shows none of it. The built survey model has typed questions (`nps` 0–10, `csat` 1–5, `ces` 1–7, `rating` 1–5, `single_choice`, `multi_choice`, `text`), pages, required flags, `showIf` conditions that refer only to earlier questions, profile fields with a server-built collection notice and `noticeHash`, and three respondent modes (`identified`, `confidential`, `open`).

## 2. Decisions

| # | Decision | Detail |
|---|---|---|
| D1 | Build scope B | **User decision 2026-12-02:** post-delivery surveys: pending invitations, answering (pages, required questions, conditions as the backend's built model defines them), dismissing an invitation, the answered history and the buyer's own results where the backend offers them. |
| D2 | Entry points | Route `/surveys` ("Khảo sát") lists `GET /me/feedback/surveys/pending` and the answered history; it is in the signed-in account menu on web and reachable from the Mini App's orders page. A completed order's detail shows a card "Khảo sát về đơn này" when a pending item has that `orderId`. No push or badge in phase 1 (**Confirmed by user decision 2026-12-03:** the list is read when the page opens; no polling, no unread badge). Signed-out buyers go to sign-in (surveys need an identity here, though the backend also admits a key for `open` surveys, which are out of scope). |
| D3 | Pending list | Each item shows the survey `name`, the stall (found with `GET /local-market/stalls?storeId=`, as the orders page does) and the order's display ID when known, and the expiry day. `complete: false` shows "Chưa tải đủ danh sách khảo sát" with "Thử lại". Invitations come soonest-expiry first (server order, kept). An always-on survey has no `invitationId`; it is answered without one. |
| D4 | Answering | `/surveys/:surveyId?invitation=<id>` reads `GET /feedback/surveys/{id}` with `Accept-Language: vi`. The client renders by `questions[].page` (one page per screen, "Tiếp" / "Quay lại" / "Gửi"), `required`, `type`, `options`, `maxLength`. A closed survey (`open: false`, `closedReason`) shows "Khảo sát đã kết thúc" and no form. |
| D5 | Conditions | `showIf` is evaluated on the client, only to decide what to show, with the backend's grammar: a leaf `{questionKey, op, value}` (`eq`, `in`, `lte`, `gte`, `answered`) or a group `{all: […]}` / `{any: […]}`; it refers to earlier questions only. A hidden question is neither required nor sent, and its stored answer is dropped from the submission when the condition turns false. The backend re-checks everything; the client's evaluation is a convenience. An unknown `op` shows the question (never hides it silently) and is warned once. |
| D6 | Submission | `POST /feedback/surveys/{id}/responses` with `surveyVersion` and `noticeHash` as read, `invitationId`, `answers [{questionKey, value | choices | text}]`, `profile` (only the fields the version collects) and `contactRequested` only when the buyer ticks it (offered only in `identified` mode). One `Idempotency-Key` per attempt is sent (the backend requires it only for unauthenticated `open` submissions, but a retry-safe key does no harm: confirmed by user decision 2026-12-03). The one-time `receiptCode` of the response is shown once with a copy button and the text that it is the only way to see or withdraw a `confidential` answer; it is **never stored, persisted or logged** (a credential). |
| D7 | Collection notice and profile | The notice items (`notice.items[].text`) are shown before the profile fields and before submission; the notice hash is sent back. Profile fields are optional unless `requirement: required`: `name`, `contact` (type and value), `gender`, `age` (a birthdate input; the backend keeps only the age), `religion` (with its own separate consent checkbox, optional only), `location` (a city picked from `referenceLists.cities`, sent with `locationSource: "manual"`), `time` (collected by the server; nothing to ask). **Confirmed by user decision 2026-12-03:** the client never reads the device position for a survey; a city is chosen by hand. The `timeZone` is the device's IANA zone. A buyer under the backend's minimum age gets `422 minor` shown as "Khảo sát này chưa dành cho bạn". |
| D8 | Dismissal | "Bỏ qua" on an invitation is `POST /me/feedback/survey-invitations/{id}/dismissal` behind `ConfirmDialog` ("Bạn sẽ không nhận lại khảo sát này"). The item leaves the list; `409` (already answered) or `422` (expired) refreshes the list. |
| D9 | Drafts | The built server draft (`PUT/GET/DELETE /me/feedback/survey-invitations/{id}/draft`, `identified` only) is **not used** in phase 1: answers live in component state, and leaving the page asks for confirmation. **Confirmed by user decision 2026-12-03:** a lost draft on a closed tab is acceptable for a short survey. |
| D10 | Answered history | `GET /me/feedback/surveys/answered?page&limit` lists the survey name, answer day and, when `reply` is present, the owner's reply; "Xem kết quả" opens `GET /me/feedback/surveys/{surveyId}/results` when `resultsAvailable`. Results show per-question aggregates only (mean, NPS, distribution) and the featured text answers; a `suppressed` question or the whole result shows "Chưa đủ câu trả lời để hiển thị". Nothing about other respondents beyond the aggregates. |
| D11 | Own answers | The stored answers are readable only with the receipt code (`GET /feedback/survey-responses/mine`), which the client does not keep. A buyer who has the code may paste it into "Xem câu trả lời của tôi" (header `X-Survey-Receipt`, used once and cleared) to review or withdraw; the by-account read is R28. |
| D12 | Refusals | Mapped by status now and by `reason` when the backend sends it (R29): `409 versionChanged` or `noticeChanged` → reload the survey, keep the typed answers where the question keys still exist, say what changed; `422 closed` / `limitReached` / `outsideWindow` / `expired` → "Khảo sát đã kết thúc"; `409 duplicate` → "Bạn đã trả lời khảo sát này"; `400` → mark the question (`field` when present). |
| D13 | Privacy | Answers, profile values and the notice are held in component state and the query cache only: never logged, never put in storage, never in a URL. The survey route's query string carries only the invitation ID. |

## 3. Deferred and Rejected

- **Deferred:** server drafts (D9); survey badges or pushes; `open`-mode public links (`/feedback/survey-channels/{slug}`) and the idea box; anonymous survey answering; follow-up contact threads beyond showing `reply`.
- **Rejected:** persisting the receipt code; reading the device's coordinates for a survey; matching refusal messages.

## 4. Tasks Authorized

[Epic 04](../tasks/completed/04-post-delivery-surveys.md): E04-T01..T06.
