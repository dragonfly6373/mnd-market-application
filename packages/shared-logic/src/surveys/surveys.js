// Post-delivery surveys (Storefront SAD §4 J10, ADR-016 D4–D13). Built backend routes (Feedback SAD §11, §12; backend
// E16-T08, T13, T14; the built code is the contract):
// - `GET /me/feedback/surveys/pending` (person): `{data: [{invitationId, surveyId, storeId, name, triggerType, orderId,
//   surveyVersion, respondentMode, eligibleFrom, expiresAt, closesAt}], complete}`; reading it creates the invitations.
// - `POST /me/feedback/survey-invitations/{id}/dismissal` → `{invitationId, surveyId, status, closedOn}`.
// - `GET /feedback/surveys/{id}` with `Accept-Language`: `{id, storeId, name, trigger, open, closedReason, opensAt,
//   closesAt, surveyVersion, respondentMode, locale, questions [{key, type, label, required, options [{code, label}],
//   maxLength, page, showIf}], profileFields [{field, requirement}], notice {locale, items [{code, requirement, text}],
//   noticeHash}, noticeHash, referenceLists {version, cities, religions}, profilePlacement}`.
// - `POST /feedback/surveys/{id}/responses` (`201`) `{surveyVersion, noticeHash, invitationId, answers [{questionKey,
//   value | choices | text}], profile {…}, contactRequested}` → the stored response with the one-time `receiptCode` and, for a rewarded survey, `reward {code}`.
// - `GET /me/feedback/surveys/answered?page&limit` → `{data: [{surveyId, storeId, name, answeredOn, resultsAvailable,
//   reply, repliedAt, reward {code}}], total, page, limit}` (`reward` only for a rewarded survey, `code` null while pending); `GET /me/feedback/surveys/{id}/results` → the shared results.
// - `GET|DELETE /feedback/survey-responses/mine` with `X-Survey-Receipt` (the receipt code, used once).
// Answers, profile values and the receipt code are personal data: held in component state and the query cache only,
// never logged, stored, or put in a URL (ADR-016 D13). The backend re-checks everything; the client's checks only
// save a round trip. Refusals are mapped by the additive `reason` of backend E16-T25 first, then by status (ADR-016
// D12); an invalid answer carries `field` (`answers.<questionKey>` or `profile.<value>`).
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { fetchStallByStore, stallByStoreKey } from '../stalls/stalls.js';

export const surveyKeys = createQueryKeys('surveys');
export const pendingSurveysKey = [...surveyKeys.all, 'pending'];
export const surveyDefinitionKey = (surveyId) => [...surveyKeys.all, 'definition', surveyId];
export const answeredSurveysKey = (page) => [...surveyKeys.all, 'answered', page];
export const surveyResultsKey = (surveyId) => [...surveyKeys.all, 'results', surveyId];

export const SurveyQuestionType = Object.freeze({
  NPS: 'nps', CSAT: 'csat', CES: 'ces', RATING: 'rating', SINGLE: 'single_choice', MULTI: 'multi_choice', TEXT: 'text',
});
/** The whole-number range of each scale question. */
export const SCALE_RANGES = Object.freeze({ nps: [0, 10], csat: [1, 5], ces: [1, 7], rating: [1, 5] });
export const ANSWERED_PAGE_SIZE = 20;

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const optionalText = (value) => text(value) || null;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const instant = (value) => (typeof value === 'string' && ISO_INSTANT.test(value) && Number.isFinite(Date.parse(value)) ? value : null);
const day = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
const wholeCount = (value) => (Number.isInteger(value) && value >= 0 ? value : null);
const isScaleType = (type) => Object.hasOwn(SCALE_RANGES, type);

// --- read adapters ---------------------------------------------------------------------------------------------

/** `{ items, complete }` for the pending list; an unusable row is dropped, a missing `complete` reads as `false`. */
export function toPendingSurveys(raw) {
  const rows = Array.isArray(raw?.data) ? raw.data : [];
  const items = rows
    .map((row) => {
      const surveyId = text(row?.surveyId);
      const name = text(row?.name);
      if (!surveyId || !name) return null;
      return {
        // An always-on survey has no invitation; it is answered without one (ADR-016 D3).
        invitationId: optionalText(row.invitationId),
        surveyId,
        storeId: optionalText(row.storeId),
        name,
        triggerType: optionalText(row.triggerType),
        orderId: optionalText(row.orderId),
        surveyVersion: Number.isInteger(row.surveyVersion) ? row.surveyVersion : null,
        respondentMode: optionalText(row.respondentMode),
        expiresAt: instant(row.expiresAt),
        closesAt: instant(row.closesAt),
      };
    })
    .filter(Boolean);
  return { items, complete: raw?.complete === true };
}

function toShowIf(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (Array.isArray(raw.all)) return { all: raw.all.map(toShowIf) };
  if (Array.isArray(raw.any)) return { any: raw.any.map(toShowIf) };
  return { questionKey: text(raw.questionKey), op: text(raw.op), value: raw.value ?? null };
}

function toQuestion(raw) {
  const key = text(raw?.key);
  const type = text(raw?.type);
  const label = text(raw?.label);
  if (!key || !type || !label) return null;
  return {
    key,
    type,
    label,
    required: raw.required === true,
    options: (Array.isArray(raw.options) ? raw.options : []).map((o) => ({ code: text(o?.code), label: text(o?.label) })).filter((o) => o.code && o.label),
    maxLength: Number.isInteger(raw.maxLength) && raw.maxLength > 0 ? raw.maxLength : null,
    page: Number.isInteger(raw.page) && raw.page >= 1 ? raw.page : 1,
    showIf: toShowIf(raw.showIf),
  };
}

/**
 * The survey a respondent answers, or null when unusable: questions in order with their page and condition, the
 * profile fields the version collects, the collection notice and its hash, the reference lists. A closed survey
 * has `open: false` and keeps its `closedReason`.
 */
export function toRespondentSurvey(raw) {
  const id = text(raw?.id);
  const name = text(raw?.name);
  const surveyVersion = raw?.surveyVersion;
  if (!id || !name || !Number.isInteger(surveyVersion)) return null;
  const items = Array.isArray(raw.notice?.items) ? raw.notice.items : [];
  const codes = (list) => (Array.isArray(list) ? list : []).map((c) => ({ code: text(c?.code), label: text(c?.label) })).filter((c) => c.code && c.label);
  return {
    id,
    storeId: optionalText(raw.storeId),
    name,
    open: raw.open !== false,
    closedReason: optionalText(raw.closedReason),
    surveyVersion,
    respondentMode: optionalText(raw.respondentMode),
    questions: (Array.isArray(raw.questions) ? raw.questions : []).map(toQuestion).filter(Boolean),
    profileFields: (Array.isArray(raw.profileFields) ? raw.profileFields : [])
      .map((f) => ({ field: text(f?.field), requirement: text(f?.requirement) === 'required' ? 'required' : 'optional' }))
      .filter((f) => f.field),
    notice: { items: items.map((i) => ({ code: text(i?.code), requirement: text(i?.requirement), text: text(i?.text) })).filter((i) => i.text) },
    noticeHash: optionalText(raw.noticeHash) ?? optionalText(raw.notice?.noticeHash),
    cities: codes(raw.referenceLists?.cities),
    religions: codes(raw.referenceLists?.religions),
  };
}

/**
 * The survey reward of a response or an answered survey (backend E16-T20, ADR-037 D9): `{ code }`, where `code` is the
 * single-use code once issued and `null` while issuing is pending (the backend retries it on the next answered-list
 * read). An absent or `null` `reward` is "no reward" (`null` here). The code is held in state and the query cache only:
 * it is never logged or stored (ADR-020).
 */
export function toReward(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return { code: optionalText(raw.code) };
}

/** The reward line of a survey's notice (`code: 'reward'`), or null when the survey names no reward. */
export const rewardNoticeItem = (survey) => survey?.notice?.items?.find((item) => item.code === 'reward') ?? null;

/** The result of a submission: the one-time `receiptCode` (a credential, shown once) and the survey it answered. */
export function toSubmissionReceipt(raw) {
  const surveyId = text(raw?.surveyId);
  if (!surveyId) return null;
  return { surveyId, respondentMode: optionalText(raw.respondentMode), receiptCode: optionalText(raw.receiptCode), submittedOn: day(raw.submittedOn), reward: toReward(raw.reward) };
}

/** `{ items, total, page, limit }`; `reply` is the owner's reply, when there is one. */
export function toAnsweredSurveys(raw) {
  const rows = Array.isArray(raw?.data) ? raw.data : [];
  const items = rows
    .map((row) => {
      const surveyId = text(row?.surveyId);
      const name = text(row?.name);
      if (!surveyId || !name) return null;
      return { surveyId, storeId: optionalText(row.storeId), name, answeredOn: day(row.answeredOn), resultsAvailable: row.resultsAvailable === true, reply: optionalText(row.reply), repliedAt: instant(row.repliedAt), reward: toReward(row.reward) };
    })
    .filter(Boolean);
  return { items, total: wholeCount(raw?.total) ?? items.length, page: wholeCount(raw?.page) ?? 0, limit: wholeCount(raw?.limit) ?? ANSWERED_PAGE_SIZE };
}

const bucket = (b) => ({ value: text(b?.value), count: wholeCount(b?.count), suppressed: b?.suppressed === true });

/**
 * The results the backend shares with a respondent: aggregates only, per question (`nps`, `csat`, `mean`,
 * `distribution`), the profile distributions and the featured text answers. A `suppressed` result or question has
 * no numbers (ADR-016 D10).
 */
export function toSharedResults(raw) {
  const surveyId = text(raw?.surveyId);
  if (!surveyId) return null;
  const mean = (value) => {
    const n = typeof value === 'string' ? Number(value) : value;
    return typeof n === 'number' && Number.isFinite(n) ? n : null;
  };
  return {
    surveyId,
    name: optionalText(raw.name),
    suppressed: raw.suppressed === true,
    responseCount: wholeCount(raw.responseCount),
    source: optionalText(raw.source),
    computedAt: instant(raw.computedAt),
    questions: (Array.isArray(raw.questions) ? raw.questions : [])
      .map((q) => ({
        key: text(q?.key),
        type: text(q?.type),
        suppressed: q?.suppressed === true,
        answered: wholeCount(q?.answered),
        nps: Number.isFinite(q?.nps) ? q.nps : null,
        csat: Number.isFinite(q?.csat) ? q.csat : null,
        mean: mean(q?.mean),
        distribution: (Array.isArray(q?.distribution) ? q.distribution : []).map(bucket).filter((b) => b.value),
      }))
      .filter((q) => q.key),
    profile: (Array.isArray(raw.profile) ? raw.profile : []).map((p) => ({ field: text(p?.field), buckets: (Array.isArray(p?.buckets) ? p.buckets : []).map(bucket).filter((b) => b.value) })).filter((p) => p.field),
    featuredAnswers: (Array.isArray(raw.featuredAnswers) ? raw.featuredAnswers : []).map((f) => ({ questionKey: text(f?.questionKey), text: text(f?.text) })).filter((f) => f.questionKey && f.text),
  };
}

// --- conditions and answers (pure) -----------------------------------------------------------------------------

/**
 * An answer in component state: a whole number (scales), an option code (`single_choice`), an array of codes
 * (`multi_choice`) or a string (`text`). A blank string, an empty array and `null` all mean "not answered".
 */
export function isAnswered(answer) {
  if (answer === null || answer === undefined) return false;
  if (typeof answer === 'number') return Number.isFinite(answer);
  if (typeof answer === 'string') return answer.trim() !== '';
  return Array.isArray(answer) && answer.length > 0;
}

const matches = (answer, expected) => {
  if (typeof expected === 'number') return answer === expected;
  if (Array.isArray(answer)) return answer.includes(expected);
  return typeof answer === 'string' && answer === expected;
};

/**
 * Whether a `showIf` condition holds for the answers so far (ADR-016 D5, the backend's grammar: a leaf `{questionKey,
 * op, value}` with `eq`, `in`, `lte`, `gte`, `answered`, or a group `{all}` / `{any}`). A condition on an unanswered
 * question is false, `answered` included. `onUnknown(op)` is called for an operation the client does not know; the
 * condition then holds, so a question is never hidden silently.
 */
export function conditionHolds(condition, answers, { onUnknown } = {}) {
  if (!condition) return true;
  if (condition.all) return condition.all.every((member) => conditionHolds(member, answers, { onUnknown }));
  if (condition.any) return condition.any.some((member) => conditionHolds(member, answers, { onUnknown }));
  const answer = answers[condition.questionKey];
  if (!['eq', 'in', 'lte', 'gte', 'answered'].includes(condition.op)) {
    onUnknown?.(condition.op);
    return true;
  }
  if (!isAnswered(answer)) return false;
  switch (condition.op) {
    case 'answered': return true;
    case 'eq': return matches(answer, condition.value);
    case 'in': return Array.isArray(condition.value) && condition.value.some((item) => matches(answer, item));
    case 'lte': return typeof answer === 'number' && typeof condition.value === 'number' && answer <= condition.value;
    default: return typeof answer === 'number' && typeof condition.value === 'number' && answer >= condition.value;
  }
}

/**
 * The questions to show, in order. A question is judged against the answers of the questions before it that are
 * themselves shown (the backend's rule: a hidden question hides what depends on it).
 */
export function visibleQuestions(questions, answers, { onUnknown } = {}) {
  const shown = [];
  const effective = {};
  for (const question of questions) {
    if (conditionHolds(question.showIf, effective, { onUnknown })) {
      shown.push(question);
      if (Object.hasOwn(answers, question.key)) effective[question.key] = answers[question.key];
    }
  }
  return shown;
}

/** The page numbers of the shown questions, ascending: `[1, 2, 3]`. */
export function surveyPages(questions) {
  return [...new Set(questions.map((q) => q.page))].sort((a, b) => a - b);
}

/**
 * Checks the answers of the shown questions (the whole survey, or one `page`): `{ ok: true }` or `{ ok: false,
 * errors }` keyed by question key with a Vietnamese message. A hidden question is never checked. The backend checks
 * again.
 */
export function validateAnswers(questions, answers, { page = null } = {}) {
  const errors = {};
  for (const question of visibleQuestions(questions, answers)) {
    if (page !== null && question.page !== page) continue;
    const answer = answers[question.key];
    if (!isAnswered(answer)) {
      if (question.required) errors[question.key] = 'Vui lòng trả lời câu hỏi này.';
      continue;
    }
    if (isScaleType(question.type)) {
      const [low, high] = SCALE_RANGES[question.type];
      if (!Number.isInteger(answer) || answer < low || answer > high) errors[question.key] = 'Vui lòng chọn một giá trị trong thang điểm.';
    } else if (question.type === SurveyQuestionType.SINGLE) {
      if (typeof answer !== 'string' || !question.options.some((o) => o.code === answer)) errors[question.key] = 'Vui lòng chọn một đáp án.';
    } else if (question.type === SurveyQuestionType.MULTI) {
      if (!Array.isArray(answer) || answer.some((code) => !question.options.some((o) => o.code === code))) errors[question.key] = 'Vui lòng chọn các đáp án có sẵn.';
    } else if (question.type === SurveyQuestionType.TEXT) {
      if (typeof answer !== 'string' || (question.maxLength && answer.trim().length > question.maxLength)) errors[question.key] = `Câu trả lời tối đa ${question.maxLength ?? 2000} ký tự.`;
    }
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, errors: {} };
}

/** The wire answers of the shown, answered questions; a hidden question's stored answer is dropped (ADR-016 D5). */
export function toWireAnswers(questions, answers) {
  return visibleQuestions(questions, answers)
    .filter((q) => isAnswered(answers[q.key]))
    .map((q) => {
      const answer = answers[q.key];
      if (isScaleType(q.type)) return { questionKey: q.key, value: answer };
      if (q.type === SurveyQuestionType.SINGLE) return { questionKey: q.key, choices: [answer] };
      if (q.type === SurveyQuestionType.MULTI) return { questionKey: q.key, choices: [...answer] };
      return { questionKey: q.key, text: answer.trim() };
    });
}

/**
 * The submission body (ADR-016 D6, D7): the version and notice hash as read, the invitation when there is one, the
 * wire answers, and only the profile values of fields the version collects. `profile.birthdate` is `YYYY-MM-DD`;
 * `religionConsent` is sent with a religion; `cityCode` goes with `locationSource: "manual"`. `contactRequested` only
 * when ticked.
 */
export function buildSubmission({ survey, answers, profile = {}, invitationId = null, contactRequested = false, timeZone = null }) {
  const collected = new Set(survey.profileFields.map((f) => f.field));
  const given = (value) => (typeof value === 'string' ? value.trim() : value);
  const body = {};
  if (collected.has('name') && given(profile.name)) body.name = given(profile.name);
  if (collected.has('contact') && given(profile.contactType) && given(profile.contactValue)) {
    body.contactType = given(profile.contactType);
    body.contactValue = given(profile.contactValue);
  }
  if (collected.has('gender') && given(profile.gender)) body.gender = given(profile.gender);
  if (collected.has('age') && given(profile.birthdate)) body.birthdate = given(profile.birthdate);
  if (collected.has('religion') && given(profile.religionCode)) {
    body.religionCode = given(profile.religionCode);
    body.religionConsent = profile.religionConsent === true;
  }
  if (collected.has('location') && given(profile.cityCode)) {
    body.cityCode = given(profile.cityCode);
    body.locationSource = 'manual';
  }
  if (timeZone && collected.has('time')) body.timeZone = timeZone;
  return {
    surveyVersion: survey.surveyVersion,
    noticeHash: survey.noticeHash,
    ...(invitationId ? { invitationId } : {}),
    answers: toWireAnswers(survey.questions, answers),
    ...(Object.keys(body).length ? { profile: body } : {}),
    ...(contactRequested && survey.respondentMode === 'identified' ? { contactRequested: true } : {}),
  };
}

// --- refusals --------------------------------------------------------------------------------------------------

export const SurveyProblem = Object.freeze({
  SIGN_IN: 'sign-in',
  NOT_FOUND: 'not-found',
  CLOSED: 'closed',
  DUPLICATE: 'duplicate',
  CHANGED: 'changed',
  MINOR: 'minor',
  NOT_ELIGIBLE: 'not-eligible',
  INVALID: 'invalid',
  RATE_LIMITED: 'rate-limited',
  OFFLINE: 'offline',
  FAILED: 'failed',
});

// The reasons of backend E16-T25 (ADR-075 D3, built): read before the status.
const BY_REASON = new Map([
  ['notFound', SurveyProblem.NOT_FOUND],
  ['channelNotFound', SurveyProblem.NOT_FOUND],
  ['channelClosed', SurveyProblem.CLOSED],
  ['answered', SurveyProblem.DUPLICATE],
  ['invalid', SurveyProblem.INVALID],
  ['signInRequired', SurveyProblem.SIGN_IN],
  ['notIdentity', SurveyProblem.SIGN_IN],
  ['notInAudience', SurveyProblem.NOT_ELIGIBLE],
  ['notRespondent', SurveyProblem.NOT_ELIGIBLE],
  ['versionChanged', SurveyProblem.CHANGED],
  ['noticeChanged', SurveyProblem.CHANGED],
  ['closed', SurveyProblem.CLOSED],
  ['limitReached', SurveyProblem.CLOSED],
  ['outsideWindow', SurveyProblem.CLOSED],
  ['expired', SurveyProblem.CLOSED],
  ['duplicate', SurveyProblem.DUPLICATE],
  ['minor', SurveyProblem.MINOR],
]);

/** The problem a failed survey call is, for the screen to word; messages are never matched. */
export function surveyProblem(error) {
  for (const entry of error?.errors ?? []) {
    if (entry.reason && BY_REASON.has(entry.reason)) return BY_REASON.get(entry.reason);
  }
  switch (error?.kind) {
    case ErrorKind.NETWORK: return SurveyProblem.OFFLINE;
    case ErrorKind.UNAUTHORIZED:
    case ErrorKind.FORBIDDEN: return SurveyProblem.SIGN_IN;
    case ErrorKind.NOT_FOUND: return SurveyProblem.NOT_FOUND;
    // Without a reason, `409` is a duplicate or a changed survey, and `422` a closed survey or a minor.
    case ErrorKind.CONFLICT: return SurveyProblem.CHANGED;
    case ErrorKind.UNPROCESSABLE: return SurveyProblem.CLOSED;
    case ErrorKind.VALIDATION: return SurveyProblem.INVALID;
    case ErrorKind.RATE_LIMITED: return SurveyProblem.RATE_LIMITED;
    default: return SurveyProblem.FAILED;
  }
}

const PROFILE_FIELDS = new Map([['name', 'name'], ['contactType', 'contact'], ['contactValue', 'contact'], ['contact', 'contact'], ['gender', 'gender'], ['birthdate', 'age'], ['religionCode', 'religion'], ['religionConsent', 'religion'], ['cityCode', 'location']]);

/**
 * The inputs a `400 invalid` refusal names (backend E16-T25 `field`): question keys from `answers.<key>` and
 * profile field names from `profile.<value>`. Empty when the backend named none.
 */
export function invalidFields(error) {
  const found = { questions: [], profile: [] };
  for (const entry of error?.errors ?? []) {
    const field = typeof entry.field === 'string' ? entry.field : '';
    if (field.startsWith('answers.')) found.questions.push(field.slice('answers.'.length).split('.')[0]);
    else if (field.startsWith('profile.') && PROFILE_FIELDS.has(field.slice('profile.'.length))) found.profile.push(PROFILE_FIELDS.get(field.slice('profile.'.length)));
  }
  return found;
}

/** The Vietnamese line for a problem (ADR-016 D12). */
export function surveyProblemText(problem) {
  switch (problem) {
    case SurveyProblem.SIGN_IN: return 'Vui lòng đăng nhập lại để tiếp tục.';
    case SurveyProblem.NOT_FOUND: return 'Không tìm thấy khảo sát này.';
    case SurveyProblem.CLOSED: return 'Khảo sát đã kết thúc.';
    case SurveyProblem.DUPLICATE: return 'Bạn đã trả lời khảo sát này.';
    case SurveyProblem.CHANGED: return 'Khảo sát đã thay đổi hoặc bạn đã trả lời rồi. Vui lòng tải lại.';
    case SurveyProblem.MINOR: return 'Khảo sát này chưa dành cho bạn.';
    case SurveyProblem.NOT_ELIGIBLE: return 'Bạn không thuộc đối tượng của khảo sát này.';
    case SurveyProblem.INVALID: return 'Câu trả lời chưa hợp lệ. Vui lòng kiểm tra lại.';
    case SurveyProblem.RATE_LIMITED: return 'Bạn thao tác quá nhanh. Vui lòng đợi một lát.';
    case SurveyProblem.OFFLINE: return 'Bạn đang ngoại tuyến. Vui lòng thử lại khi có mạng.';
    default: return 'Chưa gửi được. Vui lòng thử lại.';
  }
}

// --- calls -----------------------------------------------------------------------------------------------------

export async function fetchPendingSurveys(apiClient, { signal } = {}) {
  const { data } = await apiClient.get('/me/feedback/surveys/pending', { signal });
  return toPendingSurveys(data);
}

export async function dismissInvitation(apiClient, invitationId) {
  await apiClient.post(`/me/feedback/survey-invitations/${encodeURIComponent(invitationId)}/dismissal`);
}

export async function fetchSurvey(apiClient, surveyId, { signal } = {}) {
  const { data } = await apiClient.get(`/feedback/surveys/${encodeURIComponent(surveyId)}`, { headers: { 'Accept-Language': 'vi' }, signal });
  return toRespondentSurvey(data);
}

/** Sends the answers with one `Idempotency-Key` per attempt (ADR-016 D6); returns the receipt, shown once. */
export async function submitSurvey(apiClient, surveyId, body, { idempotencyKey } = {}) {
  const { data } = await apiClient.post(`/feedback/surveys/${encodeURIComponent(surveyId)}/responses`, body, idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined);
  return toSubmissionReceipt(data);
}

export async function fetchAnsweredSurveys(apiClient, { page = 0, limit = ANSWERED_PAGE_SIZE, signal } = {}) {
  const { data } = await apiClient.get('/me/feedback/surveys/answered', { query: { page, limit }, signal });
  return toAnsweredSurveys(data);
}

export async function fetchSurveyResults(apiClient, surveyId, { signal } = {}) {
  const { data } = await apiClient.get(`/me/feedback/surveys/${encodeURIComponent(surveyId)}/results`, { signal });
  return toSharedResults(data);
}

/** A stored response as `{ surveyId, withdrawn, submittedOn, answers }`, or null when unusable. */
export function toStoredResponse(raw) {
  const surveyId = text(raw?.surveyId);
  if (!surveyId) return null;
  const answers = (Array.isArray(raw.answers) ? raw.answers : []).map((a) => ({ questionKey: text(a?.questionKey), value: Number.isInteger(a?.value) ? a.value : null, choices: Array.isArray(a?.choices) ? a.choices.map(text).filter(Boolean) : null, text: optionalText(a?.text) })).filter((a) => a.questionKey);
  return { surveyId, withdrawn: raw.withdrawn === true, submittedOn: day(raw.submittedOn), respondentMode: optionalText(raw.respondentMode), answers };
}

/**
 * The stored answers behind a receipt code (ADR-016 D11): the code is sent once in `X-Survey-Receipt`, never kept.
 * Returns `{ surveyId, withdrawn, submittedOn, answers }`.
 */
export async function fetchResponseByReceipt(apiClient, receiptCode, { signal } = {}) {
  const { data } = await apiClient.get('/feedback/survey-responses/mine', { headers: { 'X-Survey-Receipt': receiptCode }, signal });
  return toStoredResponse(data);
}

export async function withdrawResponseByReceipt(apiClient, receiptCode) {
  await apiClient.delete('/feedback/survey-responses/mine', { headers: { 'X-Survey-Receipt': receiptCode } });
}

/**
 * The buyer's own stored response of an `identified` survey by account, without the receipt code (R28, backend
 * E16-T27, built; ADR-018 D7). Same shape as the receipt read. `confidential` and `open` responses answer `404`.
 */
export async function fetchOwnResponse(apiClient, surveyId, { signal } = {}) {
  const { data } = await apiClient.get(`/me/feedback/surveys/${encodeURIComponent(surveyId)}/response`, { signal });
  return toStoredResponse(data);
}

/** Withdraws the own response of an `identified` survey (R28, backend E16-T27, built); `422` once the survey is closed. */
export async function withdrawOwnResponse(apiClient, surveyId) {
  await apiClient.delete(`/me/feedback/surveys/${encodeURIComponent(surveyId)}/response`);
}

// --- hooks -----------------------------------------------------------------------------------------------------

const useSignedIn = () => useSessionStore((s) => s.status) === SessionStatus.SIGNED_IN;

/** The buyer's pending surveys; read when the page opens, never polled (ADR-016 D2). */
export function usePendingSurveys({ enabled = true } = {}) {
  const apiClient = useApiClient();
  const signedIn = useSignedIn();
  return useQuery({ queryKey: pendingSurveysKey, queryFn: ({ signal }) => fetchPendingSurveys(apiClient, { signal }), enabled: enabled && signedIn, retry: 1 });
}

/** One survey's definition for the answering form; a refetch must not reset the form, so it is never stale on focus. */
export function useSurvey(surveyId, { enabled = true } = {}) {
  const apiClient = useApiClient();
  return useQuery({
    queryKey: surveyDefinitionKey(surveyId),
    queryFn: ({ signal }) => fetchSurvey(apiClient, surveyId, { signal }),
    enabled: enabled && Boolean(surveyId),
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function useAnsweredSurveys(page = 0, { enabled = true } = {}) {
  const apiClient = useApiClient();
  const signedIn = useSignedIn();
  return useQuery({ queryKey: answeredSurveysKey(page), queryFn: ({ signal }) => fetchAnsweredSurveys(apiClient, { page, signal }), enabled: enabled && signedIn, retry: 1 });
}

export function useSurveyResults(surveyId, { enabled = true } = {}) {
  const apiClient = useApiClient();
  const signedIn = useSignedIn();
  return useQuery({ queryKey: surveyResultsKey(surveyId), queryFn: ({ signal }) => fetchSurveyResults(apiClient, surveyId, { signal }), enabled: enabled && signedIn && Boolean(surveyId), retry: 1 });
}

/** Dismiss and submit; either refreshes the pending and answered lists. */
export function useSurveyMutations() {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: pendingSurveysKey }), queryClient.invalidateQueries({ queryKey: [...surveyKeys.all, 'answered'] })]);
  return {
    dismiss: useMutation({ mutationFn: (invitationId) => dismissInvitation(apiClient, invitationId), onSettled: refresh }),
    submit: useMutation({ mutationFn: ({ surveyId, body, idempotencyKey }) => submitSurvey(apiClient, surveyId, body, { idempotencyKey }), onSettled: refresh }),
  };
}

/**
 * The pending-surveys screen (ADR-016 D2, D3, D8): the invitations soonest-expiry first (server order, kept), each
 * with its stall's name once known (`null` while loading, or when the store is not a stall), `complete`, and
 * `dismiss(item)`, which resolves `{ ok, problem }`; a refused dismissal (`409` answered, `422` expired) refreshes
 * the list either way. Returns props for `SurveyList` from `@mnd-market/ui`, minus the link renderer.
 */
export function usePendingSurveyList() {
  const apiClient = useApiClient();
  const query = usePendingSurveys();
  const { dismiss } = useSurveyMutations();
  const items = query.data?.items ?? [];
  const storeIds = [...new Set(items.map((item) => item.storeId).filter(Boolean))];
  const stalls = useQueries({ queries: storeIds.map((storeId) => ({ queryKey: stallByStoreKey(storeId), queryFn: ({ signal }) => fetchStallByStore(apiClient, storeId, { signal }), staleTime: 5 * 60 * 1000 })) });
  const names = new Map(storeIds.map((storeId, i) => [storeId, stalls[i]?.data?.name ?? null]));
  return {
    items: query.data ? items.map((item) => ({ ...item, stallName: names.get(item.storeId) ?? null })) : undefined,
    complete: query.data?.complete ?? true,
    isLoading: query.isPending,
    error: query.error,
    onRetry: () => query.refetch(),
    dismissingId: dismiss.isPending ? dismiss.variables : null,
    dismiss: async (item) => {
      if (!item.invitationId) return { ok: false, problem: SurveyProblem.NOT_FOUND };
      try {
        await dismiss.mutateAsync(item.invitationId);
        return { ok: true, problem: null };
      } catch (error) {
        return { ok: false, problem: surveyProblem(error) };
      }
    },
  };
}
