import { describe, expect, it } from 'vitest';
import { MOCK_SURVEYS } from '../mocks/index.js';
import { askableProfileFields, pendingForOrder, surveyPath, surveySteps, validateProfile } from './answering.js';
import { toRespondentSurvey } from './surveys.js';

const csat = toRespondentSurvey(MOCK_SURVEYS.sv_mock_csat);
const short = toRespondentSurvey(MOCK_SURVEYS.sv_mock_short);

describe('surveySteps (ADR-016 D4, D5, D7)', () => {
  it('has one step per page that still has a shown question, then the profile step', () => {
    expect(surveySteps(csat, {}).map((s) => s.kind === 'profile' ? 'profile' : s.page)).toEqual([1, 2, 'profile']);
    expect(surveySteps(csat, { nps: 10 }).map((s) => s.kind === 'profile' ? 'profile' : s.page)).toEqual([1, 2, 3, 'profile']);
    expect(surveySteps(csat, { nps: 3 }).find((s) => s.page === 2).questions.map((q) => q.key)).toEqual(['why_low', 'liked']);
  });

  it('puts the profile step first when the survey says so, and none when no field is asked', () => {
    expect(surveySteps(csat, {}, { profilePlacement: 'first' })[0].kind).toBe('profile');
    expect(surveySteps(short, {}).map((s) => s.kind)).toEqual(['questions']);
  });

  it('shows the notice on the last question step when there is no profile field', () => {
    const withNotice = { ...short, notice: { items: [{ code: 'purpose', requirement: 'required', text: 'x' }] } };
    expect(surveySteps(withNotice, {})[0].notice).toBe(true);
  });

  it('asks nothing for the server-collected time', () => {
    const survey = { ...short, profileFields: [{ field: 'time', requirement: 'optional' }] };
    expect(askableProfileFields(survey)).toEqual([]);
    expect(surveySteps(survey, {}).map((s) => s.kind)).toEqual(['questions']);
  });
});

describe('validateProfile', () => {
  const survey = { ...short, profileFields: [{ field: 'name', requirement: 'required' }, { field: 'contact', requirement: 'required' }, { field: 'gender', requirement: 'optional' }, { field: 'religion', requirement: 'optional' }] };
  it('requires only the fields marked required', () => {
    expect(validateProfile(survey, {}).errors).toEqual({ name: 'Vui lòng nhập tên.', contact: 'Vui lòng nhập cách liên hệ.' });
    expect(validateProfile(survey, { name: ' An ', contactType: 'email', contactValue: 'a@b.vn' }).ok).toBe(true);
  });
  it('a religion needs its own consent', () => {
    const profile = { name: 'An', contactType: 'email', contactValue: 'a@b.vn', religionCode: 'other' };
    expect(validateProfile(survey, profile).errors.religion).toBeTruthy();
    expect(validateProfile(survey, { ...profile, religionConsent: true }).ok).toBe(true);
  });
});

describe('helpers', () => {
  it('finds the pending survey of an order', () => {
    const items = [{ orderId: 'o1', surveyId: 's1' }, { orderId: 'o2', surveyId: 's2' }];
    expect(pendingForOrder(items, 'o2').surveyId).toBe('s2');
    expect(pendingForOrder(items, 'o3')).toBeNull();
    expect(pendingForOrder(undefined, 'o1')).toBeNull();
  });
  it('builds the route with only the invitation in the query', () => {
    expect(surveyPath('sv 1', 'inv_1')).toBe('/surveys/sv%201?invitation=inv_1');
    expect(surveyPath('sv_1', null)).toBe('/surveys/sv_1');
  });
});
