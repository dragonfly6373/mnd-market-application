// Survey routes for development and tests (ADR-016, E04-T01). Fictional data only. They mirror the BUILT backend
// (Feedback SAD §11, §12; backend E16-T08, T13, T14; the code is the contract), including its refusals: a status and an
// English message and, since backend E16-T25, the additive `reason` (and `field` on an invalid answer). PROVISIONAL: the own response by
// account (`GET|DELETE /me/feedback/surveys/{id}/response`, backend E16-T27) is built: `200` / `204`, `identified`
// responses only (`404` for the others).
// - `GET /me/feedback/surveys/pending`: a person; `complete` true; two seeded invitations for the buyer's delivered
//   order `order_mock_past_1`.
// - `POST /me/feedback/survey-invitations/:id/dismissal`: `404` unknown, `409` already answered or dismissed.
// - `GET /feedback/surveys/:id`: the respondent view; `sv_mock_csat` (three pages, conditions, profile fields),
//   `sv_mock_short` (one page, confidential), `sv_mock_closed` (`open: false`),
//   `sv_mock_reward` (one page, identified, a reward named in the notice; backend E16-T20, ADR-037 D9; no invitation).
// - A rewarded submission answers `reward: {code: null}` (issuing pending); the first answered-list read after it issues
//   the code (`MOCK_REWARD_CODE`), as the backend retries issuance on that read (a fictional value).
// - `POST /feedback/surveys/:id/responses`: checks the version and notice hash (`409`), required shown questions
//   (`400`), the minimum age (`422`), a second answer (`409`); the one-time `receiptCode` comes back once.
// - `GET /me/feedback/surveys/answered`, `GET /me/feedback/surveys/:id/results`, `GET|DELETE
//   /feedback/survey-responses/mine` with `X-Survey-Receipt`.
// - `GET|DELETE /me/feedback/surveys/:id/response` (E16-T27).
const envelope = (data, meta = null) => ({ data, meta, errors: [] });
// Since backend E16-T25 (ADR-075 D3) a refusal carries the additive `reason` and, for an invalid answer, the `field` path.
const failure = (status, code, message, reason = null, field = null) => ({ status, body: { data: null, meta: null, errors: [{ code, message, ...(field ? { field } : {}), ...(reason ? { reason } : {}) }] } });
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const needSession = ({ headers }) => (bearer(headers) ? null : failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required'));
const NOW = '2026-11-23T05:30:00Z';
const MIN_AGE = 16;

const NOTICE = { locale: 'vi', items: [{ code: 'purpose', requirement: 'required', text: 'Câu trả lời giúp gian hàng cải thiện món ăn.' }, { code: 'profile', requirement: 'optional', text: 'Thông tin hồ sơ là tùy chọn.' }], noticeHash: 'nh_mock_1' };
const REFERENCE = { version: 'ref_mock_1', cities: [{ code: 'HCM', label: 'TP. Hồ Chí Minh' }, { code: 'HN', label: 'Hà Nội' }], religions: [{ code: 'none', label: 'Không' }, { code: 'other', label: 'Khác' }] };
const q = (key, type, label, extra = {}) => ({ key, type, label, required: false, options: [], maxLength: null, page: 1, showIf: null, ...extra });

const REWARD_NOTICE = { locale: 'vi', items: [{ code: 'account.identified', requirement: null, text: 'Câu trả lời của bạn được gắn với tài khoản của bạn.' }, { code: 'reward', requirement: null, text: 'Nếu bạn đã đăng nhập, bạn nhận được một mã thưởng dùng một lần khi tham gia. Bạn nhận được mã dù trả lời thế nào: mã không bao giờ phụ thuộc vào câu trả lời của bạn. Mã gắn với lời mời này, không gắn với câu trả lời của bạn.' }, { code: 'receipt', requirement: null, text: 'Sau khi gửi, bạn nhận được một mã biên nhận.' }], noticeHash: 'nh_mock_reward' };

/** The seeded surveys by id: the respondent view (`MOCK_SURVEYS`) the mock serves. */
export const MOCK_SURVEYS = Object.freeze({
  sv_mock_csat: {
    id: 'sv_mock_csat', storeId: 'st_mock_lunch', name: 'Khảo sát sau giao hàng', trigger: 'order_delivered', open: true, closedReason: null, opensAt: null, closesAt: null, surveyVersion: 3, respondentMode: 'identified', locale: 'vi',
    questions: [
      q('nps', 'nps', 'Bạn có sẵn lòng giới thiệu quán này không?', { required: true }),
      q('csat', 'csat', 'Bạn hài lòng với đơn hàng này đến mức nào?', { page: 1 }),
      q('why_low', 'single_choice', 'Điều gì khiến bạn chưa hài lòng?', { page: 2, options: [{ code: 'late', label: 'Giao chậm' }, { code: 'taste', label: 'Món chưa ngon' }, { code: 'other', label: 'Lý do khác' }], showIf: { questionKey: 'nps', op: 'lte', value: 6 } }),
      q('liked', 'multi_choice', 'Bạn thích điều gì?', { page: 2, options: [{ code: 'taste', label: 'Hương vị' }, { code: 'speed', label: 'Giao nhanh' }, { code: 'price', label: 'Giá cả' }] }),
      q('comment', 'text', 'Bạn muốn nhắn gì cho quán?', { page: 3, maxLength: 300, showIf: { any: [{ questionKey: 'nps', op: 'gte', value: 9 }, { questionKey: 'why_low', op: 'answered' }] } }),
    ],
    profileFields: [{ field: 'name', requirement: 'optional' }, { field: 'age', requirement: 'optional' }, { field: 'location', requirement: 'optional' }],
    notice: NOTICE, noticeHash: NOTICE.noticeHash, referenceLists: REFERENCE, profilePlacement: 'last',
  },
  sv_mock_short: {
    id: 'sv_mock_short', storeId: 'st_mock_morning', name: 'Góp ý nhanh', trigger: 'order_delivered', open: true, closedReason: null, opensAt: null, closesAt: null, surveyVersion: 1, respondentMode: 'confidential', locale: 'vi',
    questions: [q('rating', 'rating', 'Bạn chấm mấy sao cho bữa sáng?', { required: true })],
    profileFields: [], notice: { locale: 'vi', items: [], noticeHash: 'nh_mock_2' }, noticeHash: 'nh_mock_2', referenceLists: { version: REFERENCE.version, cities: [], religions: [] }, profilePlacement: 'first',
  },
  sv_mock_reward: {
    id: 'sv_mock_reward', storeId: 'st_mock_lunch', name: 'Khảo sát có quà', trigger: 'always_on', open: true, closedReason: null, opensAt: null, closesAt: null, surveyVersion: 1, respondentMode: 'identified', locale: 'vi',
    questions: [q('rating', 'rating', 'Bạn chấm mấy sao cho bữa trưa?', { required: true })],
    profileFields: [], notice: REWARD_NOTICE, noticeHash: REWARD_NOTICE.noticeHash, referenceLists: { version: REFERENCE.version, cities: [], religions: [] }, profilePlacement: 'first',
  },
  sv_mock_closed: {
    id: 'sv_mock_closed', storeId: 'st_mock_lunch', name: 'Khảo sát tháng 10', trigger: 'order_delivered', open: false, closedReason: 'closed', opensAt: null, closesAt: '2026-10-31T16:59:59Z', surveyVersion: 1, respondentMode: 'identified', locale: 'vi',
    questions: [], profileFields: [], notice: { locale: 'vi', items: [], noticeHash: 'nh_mock_3' }, noticeHash: 'nh_mock_3', referenceLists: { version: REFERENCE.version, cities: [], religions: [] }, profilePlacement: 'first',
  },
});

const INVITATIONS = [
  { invitationId: 'inv_mock_1', surveyId: 'sv_mock_csat', storeId: 'st_mock_lunch', name: 'Khảo sát sau giao hàng', triggerType: 'order_delivered', orderId: 'order_mock_past_1', surveyVersion: 3, respondentMode: 'identified', eligibleFrom: NOW, expiresAt: '2026-11-30T05:30:00Z', closesAt: null },
  { invitationId: 'inv_mock_2', surveyId: 'sv_mock_short', storeId: 'st_mock_morning', name: 'Góp ý nhanh', triggerType: 'order_delivered', orderId: 'order_mock_past_2', surveyVersion: 1, respondentMode: 'confidential', eligibleFrom: NOW, expiresAt: '2026-12-02T05:30:00Z', closesAt: null },
];

/** The receipt code the mock hands out (a fictional value; the real one is a credential). */
export const MOCK_RECEIPT_CODE = 'RC-MOCK-0001';
/** The reward code the mock issues on the first answered-list read after a rewarded submission (fictional). */
export const MOCK_REWARD_CODE = 'THUONG-MOCK-0001';

export function surveyRoutes() {
  const invitations = new Map(INVITATIONS.map((i) => [i.invitationId, { ...i, state: 'pending' }]));
  const answered = new Map(); // by survey id
  const withdrawnReceipts = new Set();
  let receiptSeq = 0;

  const ageOf = (birthdate, today = new Date(NOW)) => {
    const born = new Date(`${birthdate}T00:00:00Z`);
    let years = today.getUTCFullYear() - born.getUTCFullYear();
    if (today.getUTCMonth() < born.getUTCMonth() || (today.getUTCMonth() === born.getUTCMonth() && today.getUTCDate() < born.getUTCDate())) years -= 1;
    return years;
  };

  return {
    'GET /me/feedback/surveys/pending': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const data = [...invitations.values()].filter((i) => i.state === 'pending').map((i) => ({ ...i, state: undefined }));
      return { body: envelope({ data, complete: true }) };
    },
    'POST /me/feedback/survey-invitations/:invitationId/dismissal': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const invitation = invitations.get(request.params.invitationId);
      if (!invitation) return failure(404, 'NOT_FOUND', 'Survey invitation not found', 'notFound');
      if (invitation.state !== 'pending') return failure(409, 'DOMAIN_CONFLICT', 'The invitation is already closed', 'answered');
      invitation.state = 'dismissed';
      return { body: envelope({ invitationId: invitation.invitationId, surveyId: invitation.surveyId, status: 'dismissed', closedOn: '2026-11-23' }) };
    },
    'GET /feedback/surveys/:surveyId': ({ params, headers }) => {
      if (!bearer(headers) && !headers.get('X-API-Key')) return failure(401, 'UNAUTHORIZED', 'A key is required');
      const survey = MOCK_SURVEYS[params.surveyId];
      if (!survey) return failure(404, 'NOT_FOUND', 'Survey not found', 'notFound');
      // The built engine admits a publishable key only for `open` respondent modes; the buyer's is a person.
      if (!bearer(headers)) return failure(403, 'FORBIDDEN', 'A signed-in buyer is required');
      return { body: envelope(survey) };
    },
    'POST /feedback/surveys/:surveyId/responses': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const survey = MOCK_SURVEYS[request.params.surveyId];
      if (!survey) return failure(404, 'NOT_FOUND', 'Survey not found', 'notFound');
      if (!survey.open) return failure(422, 'UNPROCESSABLE_ENTITY', 'The survey is closed', 'closed');
      const { surveyVersion, noticeHash, invitationId, answers = [], profile } = request.body ?? {};
      if (surveyVersion !== survey.surveyVersion || noticeHash !== survey.noticeHash) return failure(409, 'DOMAIN_CONFLICT', 'The survey or its notice was changed; read it again', surveyVersion !== survey.surveyVersion ? 'versionChanged' : 'noticeChanged');
      if (answered.has(survey.id)) return failure(409, 'DOMAIN_CONFLICT', 'You have already answered this survey', 'duplicate');
      const invitation = invitationId ? invitations.get(invitationId) : null;
      if (invitationId && (!invitation || invitation.surveyId !== survey.id)) return failure(404, 'NOT_FOUND', 'Survey invitation not found', 'notFound');
      const byKey = new Map(answers.map((a) => [a.questionKey, a]));
      const given = (key) => byKey.has(key);
      // The mock re-checks the required questions that are shown, with the backend's grammar for the seeded conditions.
      const nps = byKey.get('nps')?.value;
      for (const question of survey.questions) {
        if (question.required && !given(question.key)) return failure(400, 'VALIDATION_ERROR', `answers.${question.key}: is required`, 'invalid', `answers.${question.key}`);
      }
      if (given('why_low') && !(typeof nps === 'number' && nps <= 6)) return failure(400, 'VALIDATION_ERROR', 'answers.why_low: the question is not shown', 'invalid', 'answers.why_low');
      if (profile?.birthdate && ageOf(profile.birthdate) < MIN_AGE) return failure(422, 'UNPROCESSABLE_ENTITY', 'The respondent is under the minimum age', 'minor');
      if (invitation) invitation.state = 'answered';
      receiptSeq += 1;
      answered.set(survey.id, { reward: survey.id === 'sv_mock_reward' ? { code: null } : null, surveyId: survey.id, name: survey.name, storeId: survey.storeId, answers, receiptCode: receiptSeq === 1 ? MOCK_RECEIPT_CODE : `RC-MOCK-${String(receiptSeq).padStart(4, '0')}` });
      return { status: 201, body: envelope({ surveyId: survey.id, surveyVersion, respondentMode: survey.respondentMode, receiptCode: answered.get(survey.id).receiptCode, submittedOn: '2026-11-23', submittedAt: NOW, withdrawn: false, answers: answers.map((a) => ({ questionKey: a.questionKey, value: a.value ?? null, choices: a.choices ?? null, text: a.text ?? null })), profile: null, reward: answered.get(survey.id).reward }) };
    },
    'GET /me/feedback/surveys/answered': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const page = Number(request.query.get('page') ?? 0);
      const limit = Number(request.query.get('limit') ?? 20);
      if (!Number.isInteger(page) || page < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100) return failure(400, 'VALIDATION_ERROR', 'Invalid paging', 'invalid');
      // The backend retries a pending issue on this read (E16-T20): the mock issues the code on the first read.
      for (const a of answered.values()) if (a.reward && a.reward.code === null) a.reward = { code: MOCK_REWARD_CODE };
      const rows = [...answered.values()].map((a) => ({ reward: a.reward ?? null, surveyId: a.surveyId, storeId: a.storeId, name: a.name, answeredOn: '2026-11-23', resultsAvailable: a.surveyId === 'sv_mock_csat', reply: a.surveyId === 'sv_mock_csat' ? 'Cảm ơn bạn đã góp ý!' : null, repliedAt: a.surveyId === 'sv_mock_csat' ? NOW : null }));
      return { body: envelope({ data: rows.slice(page * limit, page * limit + limit), total: rows.length, page, limit }) };
    },
    'GET /me/feedback/surveys/:surveyId/results': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      if (!answered.has(request.params.surveyId)) return failure(404, 'NOT_FOUND', 'No shared results for this survey', 'notFound');
      if (request.params.surveyId === 'sv_mock_short') return { body: envelope({ surveyId: 'sv_mock_short', storeId: 'st_mock_morning', name: 'Góp ý nhanh', surveyVersion: 1, respondentMode: 'confidential', source: 'live', computedAt: NOW, suppressed: true, responseCount: null, unauthenticatedCount: null, questions: [], profile: [], featuredAnswers: [] }) };
      return { body: envelope({ surveyId: 'sv_mock_csat', storeId: 'st_mock_lunch', name: 'Khảo sát sau giao hàng', surveyVersion: 3, respondentMode: 'identified', source: 'live', computedAt: NOW, suppressed: false, responseCount: 12, unauthenticatedCount: 0, questions: [{ key: 'nps', type: 'nps', suppressed: false, answered: 12, nps: 42, csat: null, mean: null, distribution: [{ value: '10', count: 6, suppressed: false }, { value: '9', count: 3, suppressed: false }, { value: '5', count: 3, suppressed: false }], textAnswers: null }, { key: 'csat', type: 'csat', suppressed: false, answered: 12, nps: null, csat: 83, mean: null, distribution: [{ value: '5', count: 8, suppressed: false }, { value: '4', count: 2, suppressed: false }, { value: '2', count: 2, suppressed: false }], textAnswers: null }, { key: 'liked', type: 'multi_choice', suppressed: true, answered: 3, nps: null, csat: null, mean: null, distribution: [], textAnswers: null }], profile: [], featuredAnswers: [{ questionKey: 'comment', text: 'Cơm nóng, giao nhanh.' }] }) };
    },
    // Backend E16-T27 (built): identified responses only; another account or a confidential response is `404`.
    'GET /me/feedback/surveys/:surveyId/response': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const found = answered.get(request.params.surveyId);
      if (!found || MOCK_SURVEYS[found.surveyId].respondentMode !== 'identified') return failure(404, 'NOT_FOUND', 'No response for this survey');
      return { body: envelope({ surveyId: found.surveyId, surveyVersion: MOCK_SURVEYS[found.surveyId].surveyVersion, respondentMode: 'identified', submittedOn: '2026-11-23', submittedAt: NOW, withdrawn: false, answers: found.answers.map((a) => ({ questionKey: a.questionKey, value: a.value ?? null, choices: a.choices ?? null, text: a.text ?? null })), profile: null }) };
    },
    'DELETE /me/feedback/surveys/:surveyId/response': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const found = answered.get(request.params.surveyId);
      if (!found || MOCK_SURVEYS[found.surveyId].respondentMode !== 'identified') return failure(404, 'NOT_FOUND', 'No response for this survey');
      answered.delete(found.surveyId);
      return { status: 204, body: null };
    },
    'GET /feedback/survey-responses/mine': ({ headers }) => {
      const receipt = headers.get('X-Survey-Receipt');
      const found = [...answered.values()].find((a) => a.receiptCode === receipt);
      if (!receipt || !found || withdrawnReceipts.has(receipt)) return failure(404, 'NOT_FOUND', 'No response for this receipt');
      return { body: envelope({ surveyId: found.surveyId, surveyVersion: MOCK_SURVEYS[found.surveyId].surveyVersion, respondentMode: MOCK_SURVEYS[found.surveyId].respondentMode, receiptCode: null, submittedOn: '2026-11-23', submittedAt: NOW, withdrawn: false, answers: found.answers.map((a) => ({ questionKey: a.questionKey, value: a.value ?? null, choices: a.choices ?? null, text: a.text ?? null })), profile: null }) };
    },
    'DELETE /feedback/survey-responses/mine': ({ headers }) => {
      const receipt = headers.get('X-Survey-Receipt');
      const found = [...answered.values()].find((a) => a.receiptCode === receipt);
      if (!receipt || !found || withdrawnReceipts.has(receipt)) return failure(404, 'NOT_FOUND', 'No response for this receipt');
      withdrawnReceipts.add(receipt);
      answered.delete(found.surveyId);
      return { status: 204, body: null };
    },
  };
}
