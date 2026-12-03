import { describe, expect, it, vi } from 'vitest';
import { ErrorKind, createStorefrontApiClient } from '../api/storefront-api.js';
import { MOCK_RECEIPT_CODE, createStorefrontMockFetch } from '../mocks/index.js';
import { useSessionStore } from '../stores/session-store.js';
import {
  SurveyProblem,
  buildSubmission,
  conditionHolds,
  dismissInvitation,
  fetchAnsweredSurveys,
  fetchPendingSurveys,
  fetchOwnResponse,
  fetchResponseByReceipt,
  invalidFields,
  fetchSurvey,
  fetchSurveyResults,
  submitSurvey,
  surveyPages,
  surveyProblem,
  surveyProblemText,
  toAnsweredSurveys,
  toPendingSurveys,
  toRespondentSurvey,
  toReward,
  rewardNoticeItem,
  toSubmissionReceipt,
  toSharedResults,
  toWireAnswers,
  validateAnswers,
  visibleQuestions,
  withdrawOwnResponse,
  withdrawResponseByReceipt,
} from './surveys.js';

// ADR-016 against the survey mock (the built E16-T08, T13, T14 routes; with the additive refusal `reason` and `field` of E16-T25).
function client({ signedIn = true } = {}) {
  if (signedIn) useSessionStore.getState().signIn('id-token-1');
  else useSessionStore.getState().signOut?.();
  return createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: vi.fn(createStorefrontMockFetch()) });
}
const failureOf = (promise) => promise.then(() => null, (error) => error);

describe('adapters', () => {
  it('reads the pending list, dropping unusable rows and reading a missing flag as incomplete', () => {
    const list = toPendingSurveys({ data: [{ invitationId: 'i1', surveyId: 's1', name: 'Khảo sát', orderId: 'o1', expiresAt: '2026-11-30T05:30:00Z', surveyVersion: 2 }, { surveyId: 's2', name: ' ' }, null, { surveyId: 's3', name: 'Luôn mở' }] });
    expect(list.complete).toBe(false);
    expect(list.items.map((i) => [i.surveyId, i.invitationId])).toEqual([['s1', 'i1'], ['s3', null]]);
    expect(toPendingSurveys(null)).toEqual({ items: [], complete: false });
    expect(toPendingSurveys({ data: [], complete: true }).complete).toBe(true);
  });

  it('reads a respondent survey: questions with pages and conditions, profile fields, notice, reference lists', async () => {
    const survey = await fetchSurvey(client(), 'sv_mock_csat');
    expect(survey).toMatchObject({ id: 'sv_mock_csat', open: true, surveyVersion: 3, respondentMode: 'identified', noticeHash: 'nh_mock_1' });
    expect(survey.questions.map((q) => [q.key, q.type, q.page, q.required])).toEqual([['nps', 'nps', 1, true], ['csat', 'csat', 1, false], ['why_low', 'single_choice', 2, false], ['liked', 'multi_choice', 2, false], ['comment', 'text', 3, false]]);
    expect(survey.questions[2].options[0]).toEqual({ code: 'late', label: 'Giao chậm' });
    expect(survey.profileFields).toEqual([{ field: 'name', requirement: 'optional' }, { field: 'age', requirement: 'optional' }, { field: 'location', requirement: 'optional' }]);
    expect(survey.notice.items).toHaveLength(2);
    expect(survey.cities[0]).toEqual({ code: 'HCM', label: 'TP. Hồ Chí Minh' });
    expect(toRespondentSurvey({ id: 'x', name: 'y' })).toBeNull();
    expect(toRespondentSurvey({ id: 'x', name: 'y', surveyVersion: 1, open: false, closedReason: 'closed' })).toMatchObject({ open: false, closedReason: 'closed', questions: [] });
  });

  it('reads answered history and shared results with suppression, never deriving numbers', () => {
    expect(toAnsweredSurveys({ data: [{ surveyId: 's1', name: 'A', answeredOn: '2026-11-23', resultsAvailable: true, reply: ' Cảm ơn ' }, { name: 'no id' }], total: 1, page: 0, limit: 20 })).toEqual({ items: [{ surveyId: 's1', storeId: null, name: 'A', answeredOn: '2026-11-23', resultsAvailable: true, reply: 'Cảm ơn', repliedAt: null, reward: null }], total: 1, page: 0, limit: 20 });
    const results = toSharedResults({ surveyId: 's1', suppressed: false, responseCount: 12, questions: [{ key: 'nps', type: 'nps', suppressed: false, answered: 12, nps: 42, distribution: [{ value: '10', count: 6, suppressed: false }, { value: '9', count: null, suppressed: true }] }, { key: 'x', type: 'rating', suppressed: true, mean: '4.25' }], featuredAnswers: [{ questionKey: 'c', text: 'Ngon' }, { questionKey: 'c', text: '' }] });
    expect(results.questions[0]).toMatchObject({ nps: 42, mean: null });
    expect(results.questions[0].distribution[1]).toEqual({ value: '9', count: null, suppressed: true });
    expect(results.questions[1]).toMatchObject({ suppressed: true, mean: 4.25 });
    expect(results.featuredAnswers).toEqual([{ questionKey: 'c', text: 'Ngon' }]);
    expect(toSharedResults({})).toBeNull();
  });
});

describe('show conditions (the backend grammar)', () => {
  const answers = { nps: 5, why: 'late', liked: ['taste', 'price'], note: 'ok' };
  it('evaluates eq, in, lte, gte and answered on scales, choices, lists and text', () => {
    const holds = (c) => conditionHolds(c, answers);
    expect(holds({ questionKey: 'nps', op: 'eq', value: 5 })).toBe(true);
    expect(holds({ questionKey: 'nps', op: 'lte', value: 6 })).toBe(true);
    expect(holds({ questionKey: 'nps', op: 'gte', value: 9 })).toBe(false);
    expect(holds({ questionKey: 'why', op: 'eq', value: 'late' })).toBe(true);
    expect(holds({ questionKey: 'why', op: 'in', value: ['taste', 'late'] })).toBe(true);
    expect(holds({ questionKey: 'liked', op: 'eq', value: 'price' })).toBe(true);
    expect(holds({ questionKey: 'note', op: 'answered' })).toBe(true);
  });

  it('is false for an unanswered question, `answered` included, and groups combine members', () => {
    expect(conditionHolds({ questionKey: 'missing', op: 'answered' }, answers)).toBe(false);
    expect(conditionHolds({ questionKey: 'missing', op: 'eq', value: 1 }, answers)).toBe(false);
    expect(conditionHolds({ all: [{ questionKey: 'nps', op: 'lte', value: 6 }, { questionKey: 'why', op: 'answered' }] }, answers)).toBe(true);
    expect(conditionHolds({ all: [{ questionKey: 'nps', op: 'gte', value: 9 }, { questionKey: 'why', op: 'answered' }] }, answers)).toBe(false);
    expect(conditionHolds({ any: [{ questionKey: 'nps', op: 'gte', value: 9 }, { questionKey: 'why', op: 'answered' }] }, answers)).toBe(true);
    expect(conditionHolds(null, {})).toBe(true);
  });

  it('shows the question for an unknown operation and reports it, never hiding silently', () => {
    const onUnknown = vi.fn();
    expect(conditionHolds({ questionKey: 'nps', op: 'between', value: [1, 2] }, answers, { onUnknown })).toBe(true);
    expect(onUnknown).toHaveBeenCalledWith('between');
  });

  it('hides what depends on a hidden question and drops its stored answer from the wire', async () => {
    const survey = await fetchSurvey(client(), 'sv_mock_csat');
    const detractor = { nps: 3, why_low: 'late', comment: 'Giao chậm quá' };
    expect(visibleQuestions(survey.questions, detractor).map((q) => q.key)).toEqual(['nps', 'csat', 'why_low', 'liked', 'comment']);
    const promoter = { nps: 10, why_low: 'late', comment: 'Tuyệt' };
    // `why_low` is hidden for a promoter, and so is anything that needs it; `comment` is shown by the nps branch.
    expect(visibleQuestions(survey.questions, promoter).map((q) => q.key)).toEqual(['nps', 'csat', 'liked', 'comment']);
    expect(toWireAnswers(survey.questions, promoter)).toEqual([{ questionKey: 'nps', value: 10 }, { questionKey: 'comment', text: 'Tuyệt' }]);
    expect(visibleQuestions(survey.questions, { nps: 7 }).map((q) => q.key)).toEqual(['nps', 'csat', 'liked']);
    expect(surveyPages(visibleQuestions(survey.questions, { nps: 7 }))).toEqual([1, 2]);
  });
});

describe('answers', () => {
  const questions = [
    { key: 'nps', type: 'nps', required: true, options: [], maxLength: null, page: 1, showIf: null },
    { key: 'one', type: 'single_choice', required: false, options: [{ code: 'a', label: 'A' }], maxLength: null, page: 2, showIf: null },
    { key: 'many', type: 'multi_choice', required: true, options: [{ code: 'a', label: 'A' }, { code: 'b', label: 'B' }], maxLength: null, page: 2, showIf: null },
    { key: 'note', type: 'text', required: false, options: [], maxLength: 5, page: 2, showIf: { questionKey: 'nps', op: 'lte', value: 6 } },
  ];
  it('requires shown required questions and checks ranges, options and length', () => {
    expect(validateAnswers(questions, {})).toEqual({ ok: false, errors: { nps: 'Vui lòng trả lời câu hỏi này.', many: 'Vui lòng trả lời câu hỏi này.' } });
    expect(validateAnswers(questions, { nps: 11, one: 'z', many: ['a', 'c'], })).toMatchObject({ ok: false, errors: { nps: expect.any(String), one: expect.any(String), many: expect.any(String) } });
    expect(validateAnswers(questions, { nps: 4, many: ['a'], note: '123456' }).errors.note).toBe('Câu trả lời tối đa 5 ký tự.');
    expect(validateAnswers(questions, { nps: 8, many: ['a'], note: '123456789' }).ok).toBe(true); // hidden: not checked
  });
  it('checks one page at a time', () => {
    expect(validateAnswers(questions, {}, { page: 1 }).errors).toEqual({ nps: 'Vui lòng trả lời câu hỏi này.' });
    expect(validateAnswers(questions, { nps: 0 }, { page: 1 }).ok).toBe(true);
  });
  it('builds the wire answers by type, with text trimmed', () => {
    expect(toWireAnswers(questions, { nps: 3, one: 'a', many: ['a', 'b'], note: ' ổn ' })).toEqual([{ questionKey: 'nps', value: 3 }, { questionKey: 'one', choices: ['a'] }, { questionKey: 'many', choices: ['a', 'b'] }, { questionKey: 'note', text: 'ổn' }]);
  });
  it('builds the submission with the version, the notice hash and only the profile fields the version collects', async () => {
    const survey = await fetchSurvey(client(), 'sv_mock_csat');
    const body = buildSubmission({ survey, answers: { nps: 9 }, invitationId: 'inv_mock_1', contactRequested: true, timeZone: 'Asia/Ho_Chi_Minh', profile: { name: ' Lan ', birthdate: '1990-05-01', cityCode: 'HCM', gender: 'f', religionCode: 'none', religionConsent: true } });
    expect(body).toEqual({ surveyVersion: 3, noticeHash: 'nh_mock_1', invitationId: 'inv_mock_1', answers: [{ questionKey: 'nps', value: 9 }], profile: { name: 'Lan', birthdate: '1990-05-01', cityCode: 'HCM', locationSource: 'manual' }, contactRequested: true });
    const confidential = await fetchSurvey(client(), 'sv_mock_short');
    expect(buildSubmission({ survey: confidential, answers: { rating: 5 }, contactRequested: true })).toEqual({ surveyVersion: 1, noticeHash: 'nh_mock_2', answers: [{ questionKey: 'rating', value: 5 }] });
  });
});

describe('the built survey routes (mock)', () => {
  it('lists the pending invitations, dismisses one, and refuses a second dismissal', async () => {
    const api = client();
    const pending = await fetchPendingSurveys(api);
    expect(pending.complete).toBe(true);
    expect(pending.items.map((i) => i.invitationId)).toEqual(['inv_mock_1', 'inv_mock_2']);
    await dismissInvitation(api, 'inv_mock_2');
    expect((await fetchPendingSurveys(api)).items.map((i) => i.invitationId)).toEqual(['inv_mock_1']);
    expect((await failureOf(dismissInvitation(api, 'inv_mock_2'))).kind).toBe(ErrorKind.CONFLICT);
    expect((await failureOf(dismissInvitation(api, 'nope'))).kind).toBe(ErrorKind.NOT_FOUND);
  });

  it('needs a person: an API key alone is 403', async () => {
    expect((await failureOf(fetchPendingSurveys(client({ signedIn: false })))).kind).toBe(ErrorKind.FORBIDDEN);
  });

  it('submits once, shows the receipt code once, then lists the survey as answered with its results', async () => {
    const api = client();
    const survey = await fetchSurvey(api, 'sv_mock_csat');
    const receipt = await submitSurvey(api, survey.id, buildSubmission({ survey, answers: { nps: 10, comment: 'Ngon' }, invitationId: 'inv_mock_1' }), { idempotencyKey: 'k1' });
    expect(receipt).toMatchObject({ surveyId: 'sv_mock_csat', receiptCode: MOCK_RECEIPT_CODE });
    expect((await fetchPendingSurveys(api)).items.map((i) => i.invitationId)).toEqual(['inv_mock_2']);
    const answered = await fetchAnsweredSurveys(api);
    expect(answered.items[0]).toMatchObject({ surveyId: 'sv_mock_csat', resultsAvailable: true, reply: 'Cảm ơn bạn đã góp ý!' });
    const results = await fetchSurveyResults(api, 'sv_mock_csat');
    expect(results).toMatchObject({ suppressed: false, responseCount: 12 });
    expect(results.questions.find((q) => q.key === 'liked')).toMatchObject({ suppressed: true, distribution: [] });
    const again = await failureOf(submitSurvey(api, survey.id, buildSubmission({ survey, answers: { nps: 10 } })));
    expect(surveyProblem(again)).toBe(SurveyProblem.DUPLICATE);
  });

  it('refuses a changed survey, a missing required answer, a minor and a closed survey', async () => {
    const api = client();
    const survey = await fetchSurvey(api, 'sv_mock_csat');
    const base = buildSubmission({ survey, answers: { nps: 9 } });
    expect((await failureOf(submitSurvey(api, survey.id, { ...base, noticeHash: 'stale' }))).kind).toBe(ErrorKind.CONFLICT);
    expect((await failureOf(submitSurvey(api, survey.id, { ...base, answers: [] }))).kind).toBe(ErrorKind.VALIDATION);
    const minor = await failureOf(submitSurvey(api, survey.id, { ...base, profile: { birthdate: '2015-01-01' } }));
    expect(minor.kind).toBe(ErrorKind.UNPROCESSABLE);
    const closed = await fetchSurvey(api, 'sv_mock_closed');
    expect(closed.open).toBe(false);
    expect((await failureOf(submitSurvey(api, 'sv_mock_closed', { surveyVersion: 1, noticeHash: 'nh_mock_3', answers: [] }))).kind).toBe(ErrorKind.UNPROCESSABLE);
  });

  it('reads and withdraws an answer by receipt code, the code going only in the header', async () => {
    const api = client();
    const survey = await fetchSurvey(api, 'sv_mock_short');
    const receipt = await submitSurvey(api, survey.id, buildSubmission({ survey, answers: { rating: 4 } }));
    const stored = await fetchResponseByReceipt(api, receipt.receiptCode);
    expect(stored).toEqual({ surveyId: 'sv_mock_short', withdrawn: false, submittedOn: '2026-11-23', respondentMode: 'confidential', answers: [{ questionKey: 'rating', value: 4, choices: null, text: null }] });
    await withdrawResponseByReceipt(api, receipt.receiptCode);
    expect((await failureOf(fetchResponseByReceipt(api, receipt.receiptCode))).kind).toBe(ErrorKind.NOT_FOUND);
    expect((await failureOf(fetchResponseByReceipt(api, 'RC-WRONG'))).kind).toBe(ErrorKind.NOT_FOUND);
  });
});

describe('surveyProblem', () => {
  const error = (kind, reason) => ({ kind, errors: reason ? [{ code: 'X', message: 'm', reason }] : [] });
  it('reads the reason first, then the status; messages are never matched', () => {
    expect(surveyProblem(error(ErrorKind.CONFLICT, 'duplicate'))).toBe(SurveyProblem.DUPLICATE);
    expect(surveyProblem(error(ErrorKind.CONFLICT, 'versionChanged'))).toBe(SurveyProblem.CHANGED);
    expect(surveyProblem(error(ErrorKind.UNPROCESSABLE, 'minor'))).toBe(SurveyProblem.MINOR);
    expect(surveyProblem(error(ErrorKind.UNPROCESSABLE, 'limitReached'))).toBe(SurveyProblem.CLOSED);
    expect(surveyProblem(error(ErrorKind.UNPROCESSABLE))).toBe(SurveyProblem.CLOSED);
    expect(surveyProblem(error(ErrorKind.CONFLICT, 'answered'))).toBe(SurveyProblem.DUPLICATE);
    expect(surveyProblem(error(ErrorKind.UNPROCESSABLE, 'notInAudience'))).toBe(SurveyProblem.NOT_ELIGIBLE);
    expect(surveyProblem(error(ErrorKind.FORBIDDEN, 'notIdentity'))).toBe(SurveyProblem.SIGN_IN);
    expect(surveyProblem(error(ErrorKind.NOT_FOUND, 'channelNotFound'))).toBe(SurveyProblem.NOT_FOUND);
    expect(surveyProblem(error(ErrorKind.NETWORK))).toBe(SurveyProblem.OFFLINE);
    expect(surveyProblem(error(ErrorKind.UNAUTHORIZED))).toBe(SurveyProblem.SIGN_IN);
    expect(surveyProblem(error(ErrorKind.VALIDATION))).toBe(SurveyProblem.INVALID);
    expect(surveyProblem({ kind: 'server', errors: [{ message: 'Khảo sát đã kết thúc' }] })).toBe(SurveyProblem.FAILED);
    expect(surveyProblemText(SurveyProblem.MINOR)).toBe('Khảo sát này chưa dành cho bạn.');
  });
});

describe('invalidFields (backend E16-T25 `field`)', () => {
  it('names question keys and profile fields, and ignores other paths', () => {
    const error = { kind: ErrorKind.VALIDATION, errors: [{ field: 'answers.nps', message: 'm', reason: 'invalid' }, { field: 'profile.birthdate', message: 'm' }, { field: 'profile.contactValue', message: 'm' }, { field: 'surveyVersion', message: 'm' }, { message: 'm' }] };
    expect(invalidFields(error)).toEqual({ questions: ['nps'], profile: ['age', 'contact'] });
    expect(invalidFields(null)).toEqual({ questions: [], profile: [] });
  });
  it('the mock refuses a missing required answer with the reason and the field', async () => {
    const failure = await failureOf(submitSurvey(client(), 'sv_mock_csat', { surveyVersion: 3, noticeHash: 'nh_mock_1', answers: [] }));
    expect(failure.errors[0]).toMatchObject({ reason: 'invalid', field: 'answers.nps' });
    expect(invalidFields(failure)).toEqual({ questions: ['nps'], profile: [] });
  });
});

describe('the own response by account (backend E16-T27, built)', () => {
  it('reads and withdraws an identified response, and answers 404 for a confidential one', async () => {
    const api = client();
    await submitSurvey(api, 'sv_mock_csat', { surveyVersion: 3, noticeHash: 'nh_mock_1', answers: [{ questionKey: 'nps', value: 9 }] });
    await submitSurvey(api, 'sv_mock_short', { surveyVersion: 1, noticeHash: 'nh_mock_2', answers: [{ questionKey: 'rating', value: 4 }] });
    const own = await fetchOwnResponse(api, 'sv_mock_csat');
    expect(own).toMatchObject({ surveyId: 'sv_mock_csat', withdrawn: false, respondentMode: 'identified', answers: [{ questionKey: 'nps', value: 9 }] });
    expect((await failureOf(fetchOwnResponse(api, 'sv_mock_short'))).kind).toBe(ErrorKind.NOT_FOUND);
    await withdrawOwnResponse(api, 'sv_mock_csat');
    expect((await failureOf(fetchOwnResponse(api, 'sv_mock_csat'))).kind).toBe(ErrorKind.NOT_FOUND);
  });
});

describe('survey reward (ADR-020, backend E16-T20)', () => {
  it('reads {code}, a pending {code: null} and treats an absent or malformed reward as none', () => {
    expect(toReward({ code: 'ABC-1' })).toEqual({ code: 'ABC-1' });
    expect(toReward({ code: null })).toEqual({ code: null });
    expect(toReward({ code: '  ' })).toEqual({ code: null });
    expect(toReward({})).toEqual({ code: null });
    expect(toReward(null)).toBeNull();
    expect(toReward(undefined)).toBeNull();
    expect(toReward('ABC')).toBeNull();
    expect(toReward(['ABC'])).toBeNull();
  });

  it('carries the reward on the receipt and on answered rows; no reward key means none', () => {
    expect(toSubmissionReceipt({ surveyId: 's1', reward: { code: 'C1' } }).reward).toEqual({ code: 'C1' });
    expect(toSubmissionReceipt({ surveyId: 's1' }).reward).toBeNull();
    const rows = toAnsweredSurveys({ data: [{ surveyId: 's1', name: 'A', reward: { code: null } }, { surveyId: 's2', name: 'B' }], total: 2, page: 0, limit: 20 }).items;
    expect(rows.map((r) => r.reward)).toEqual([{ code: null }, null]);
  });

  it('finds the reward line of a notice by its code', () => {
    const survey = { notice: { items: [{ code: 'retention', text: 'a' }, { code: 'reward', text: 'b' }] } };
    expect(rewardNoticeItem(survey).text).toBe('b');
    expect(rewardNoticeItem({ notice: { items: [] } })).toBeNull();
    expect(rewardNoticeItem(null)).toBeNull();
  });

  it('the mock answers a rewarded submission with a pending reward and issues the code on the answered-list read', async () => {
    const api = client();
    const sent = await submitSurvey(api, 'sv_mock_reward', { surveyVersion: 1, noticeHash: 'nh_mock_reward', answers: [{ questionKey: 'rating', value: 5 }] });
    expect(sent.reward).toEqual({ code: null });
    const list = await fetchAnsweredSurveys(api);
    expect(list.items[0].reward).toEqual({ code: 'THUONG-MOCK-0001' });
  });
});
