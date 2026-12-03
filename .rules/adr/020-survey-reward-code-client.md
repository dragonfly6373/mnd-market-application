# ADR-020: Survey Reward Code in the Storefront

**Status:** APPROVED (autopilot, 2026-12-03). The backend decision it follows is the user's (backend ADR-037 §6 amendment, 2026-12-03); the client choices (D1–D5) are autopilot design choices, and the product wording choices are marked confirmed by user decision 2026-12-03.
**Date:** 2026-12-03
**Scope:** How both apps show the reward of a store survey: the notice line before answering, the code on the submission receipt, the pending state, and the code on the answered list. Extends [ADR-016](016-post-delivery-surveys-client.md) D6, D10, D13.
**Backend records relied on:** backend ADR-037 D9 and §6 (user decision 2026-12-03); backend E16-T20 (survey rewards, feedback) and E05-T08 (pricing contract), read in the backend `sandbox/main` code, not documentation: `SurveyNotice` (the `reward` notice item, whose text and hash change when a reward is named), `StoredSurveyResponse.reward`, `AnsweredSurveyList.AnsweredSurvey.reward`, `SurveyRewardView(String code)`, `SurveyResponseService` (issue on submission for a signed-in caller with an invitation; `retryMissing` on the answered-list read).
**Backend requests:** none. The contract is built.
**Tasks:** [E04-T06](../tasks/completed/E04-T06-survey-reward-code.md)

---

## 1. Decisions

| # | Decision | Detail |
|---|---|---|
| D1 | The reward line is shown before the first answer | The notice item `code: 'reward'` is rendered as a note on the first screen of the form, and left out of the notice list there so it is not shown twice. The text is the backend's (it states: signed-in only, never depends on the answers, linked to the invitation). The client adds no promise of its own. A notice without the item means no reward line. |
| D2 | `reward` is `{code}` or absent | `toReward(raw)`: an object gives `{code}` (`code` a non-blank string, else `null`); anything else (absent, `null`) is "no reward" and nothing renders. No other key is read. Parsed on the submission receipt and on each answered-list row. |
| D3 | A pending code is re-read, not polled | `code: null` shows "Mã thưởng của bạn đang được cấp…" with one button, "Kiểm tra lại". On the receipt the button reads the answered list once (page 0, not cached) and takes the reward of the row for that survey; the backend retries issuance on that read. In the list the button refetches the list. There is no timer and no loop. A failed or still-pending re-read says "Mã thưởng chưa sẵn sàng". |
| D4 | The code is a value to copy, never kept | The code shows with a copy button (Clipboard API; "Đã sao chép"). It lives in hook state and the query cache only, like the receipt code (ADR-016 D13): never logged, stored in `localStorage`, or put in a URL. |
| D5 | Checkout is not changed | There is no promotion-code field in checkout and this task does not add one. Whether the code is usable there is a proposal (§3). |

## 2. Deferred and Rejected

- **Deferred:** reward code on the own-response views (by account, by receipt code). The backend sets `reward` only on the submission response and the answered list (`withReward` is called once, in the submission path); the parser tolerates the key there but nothing renders it.
- **Rejected:** a polling loop for a pending code (D3); showing the code from a stored copy after the page closes (D4).

## 3. Proposal: using the code at checkout

The backend clones a single-use promotion code per invitation. The storefront checkout has no code-entry field, so the code cannot be used there today. Adding a field would need: a cart route to apply a promotion code (not yet requested or documented), and, per backend finding E05-T08 / E16-T20 handoff, promotion redemptions are **not counted yet**, so a code is not enforced as single-use at checkout. This is a proposal for the user; no request is written and no checkout change is made.

## 4. Assumptions (confirmed by user decision 2026-12-03)

1. The pending line's wording and that a manual "Kiểm tra lại" is enough (no automatic re-read).
2. The reward line sits on the first screen only (not on every screen).
3. A survey answered by a respondent whose invitation is missing (always-on) may show `reward: null`: it is read as "no reward".
