// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ApiClientProvider, createStorefrontApiClient } from '../api/storefront-api.js';
import { MOCK_CONTACT_CODE, MOCK_CONTACT_UNDELIVERABLE_PHONE, createStorefrontMockFetch } from '../mocks/index.js';
import { createQueryClient } from '../query/query-client.js';
import { useSessionStore } from '../stores/session-store.js';
import {
  ContactType,
  contactPhoneProblem,
  contactPhonesOfType,
  createContactPhone,
  deleteContactPhone,
  fetchContactPhones,
  formatVnMobile,
  normalizeVnMobile,
  requestContactCode,
  setPrimaryContactPhone,
  toContactPhone,
  toContactPhoneBody,
  updateContactPhone,
  useContactPhones,
  verifyContactCode,
} from './contact-phones.js';

// ADR-034 D3 against the contact phone mock (built store E06-T09 routes, IAM phone verification).
const client = () => createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: createStorefrontMockFetch() });
const signIn = () => useSessionStore.getState().signIn('id-token-1');
const refusal = async (promise) => promise.then(() => null, (error) => error);
const body = (over = {}) => ({ contactType: 'EMERGENCY', name: 'Mẹ', phone: '+84912345678', ...over });
const wrapperFor = (api) => {
  const queryClient = createQueryClient({ queries: { retryDelay: 0 } });
  return ({ children }) => createElement(QueryClientProvider, { client: queryClient }, createElement(ApiClientProvider, { client: api }, children));
};

beforeEach(() => {
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

describe('Vietnamese numbers', () => {
  it('normalises every typed form to +84 and rejects the rest', () => {
    for (const typed of ['0912345678', '0912 345 678', '84912345678', '+84 912.345.678', '0084912345678', '(0912) 345-678']) expect(normalizeVnMobile(typed)).toBe('+84912345678');
    for (const typed of ['', '0212345678', '091234567', '+8491234567890', '+14155550123', null, undefined]) expect(normalizeVnMobile(typed)).toBeNull();
    expect(formatVnMobile('0912345678')).toBe('+84 912 345 678');
    expect(formatVnMobile('abc')).toBe('abc');
  });
});

describe('readers and form', () => {
  it('reads a contact with the unverified flag, drops a row without an ID or number', () => {
    expect(toContactPhone({ id: 'c1', contactType: 'EMERGENCY', name: ' Mẹ ', relationship: '', phone: '+84912345678', primary: true, unverified: true })).toEqual({ id: 'c1', contactType: 'EMERGENCY', name: 'Mẹ', relationship: null, phone: '+84912345678', primary: true, verified: false });
    expect(toContactPhone({ id: 'c2', phone: '+84912345678', unverified: false }).verified).toBe(true);
    expect(toContactPhone({ phone: '+84912345678' })).toBeNull();
    expect(toContactPhone({ id: 'c3' })).toBeNull();
  });

  it('builds the body with a +84 number, and names the field that is wrong', () => {
    expect(toContactPhoneBody({ contactType: 'NOTIFICATION', name: ' Lan ', relationship: ' Vợ ', phone: '0912 345 678', primary: true })).toEqual({ ok: true, body: { contactType: 'NOTIFICATION', name: 'Lan', relationship: 'Vợ', phone: '+84912345678', primary: true } });
    expect(toContactPhoneBody({ contactType: 'EMERGENCY', name: 'A', phone: '0912345678' }).body).toEqual({ contactType: 'EMERGENCY', name: 'A', phone: '+84912345678' });
    expect(toContactPhoneBody({ contactType: 'EMERGENCY', name: '  ', phone: '0912345678' })).toMatchObject({ ok: false, field: 'name' });
    expect(toContactPhoneBody({ contactType: 'EMERGENCY', name: 'A', phone: '12345' })).toMatchObject({ ok: false, field: 'phone' });
    expect(toContactPhoneBody({ contactType: 'EMERGENCY', name: 'A', relationship: 'x'.repeat(101), phone: '0912345678' })).toMatchObject({ ok: false, field: 'relationship' });
    expect(toContactPhoneBody({ contactType: 'OTHER', name: 'A', phone: '0912345678' })).toMatchObject({ ok: false, field: 'contactType' });
  });

  it('lists a type with its primary first', () => {
    const phones = [{ id: 'a', contactType: 'EMERGENCY', primary: false }, { id: 'b', contactType: 'NOTIFICATION', primary: true }, { id: 'c', contactType: 'EMERGENCY', primary: true }];
    expect(contactPhonesOfType(phones, ContactType.EMERGENCY).map((p) => p.id)).toEqual(['c', 'a']);
  });
});

describe('the routes (mock of the built store)', () => {
  it('creates, lists, makes primary, updates and deletes, with the store keeping one primary per type', async () => {
    signIn();
    const api = client();
    expect(await fetchContactPhones(api)).toEqual([]);
    const first = await createContactPhone(api, body());
    expect(first).toMatchObject({ primary: true, verified: false });
    const second = await createContactPhone(api, body({ name: 'Bố', phone: '+84912345679' }));
    expect(second.primary).toBe(false);
    expect((await setPrimaryContactPhone(api, second.id)).primary).toBe(true);
    expect((await fetchContactPhones(api)).map((p) => [p.name, p.primary])).toEqual([['Mẹ', false], ['Bố', true]]);
    expect((await updateContactPhone(api, first.id, body({ name: 'Mẹ yêu' }))).name).toBe('Mẹ yêu');
    await deleteContactPhone(api, second.id);
    expect((await fetchContactPhones(api)).map((p) => [p.name, p.primary])).toEqual([['Mẹ yêu', true]]);
  });

  it('reads the store limit of two per type from its 409, and another type is free', async () => {
    signIn();
    const api = client();
    await createContactPhone(api, body());
    await createContactPhone(api, body({ phone: '+84912345679' }));
    const third = await refusal(createContactPhone(api, body({ phone: '+84912345670' })));
    expect(third.status).toBe(409);
    expect(contactPhoneProblem(third, 'create')).toBe('limit');
    expect(await createContactPhone(api, body({ contactType: 'NOTIFICATION' }))).toMatchObject({ primary: true });
  });

  it('reads the store refusals by status: a changed type (400), an unknown contact (404), a missing session', async () => {
    signIn();
    const api = client();
    const created = await createContactPhone(api, body());
    expect(contactPhoneProblem(await refusal(updateContactPhone(api, created.id, body({ contactType: 'NOTIFICATION' }))), 'update')).toBe('invalid');
    expect(contactPhoneProblem(await refusal(deleteContactPhone(api, 'cph_none')), 'delete')).toBe('gone');
    useSessionStore.getState().signOut();
    expect(contactPhoneProblem(await refusal(fetchContactPhones(client())))).toBe('signIn');
  });

  it('verifies a number by code, then links it; the link is refused before the code', async () => {
    signIn();
    const api = client();
    const created = await createContactPhone(api, body());
    const premature = await refusal(verifyContactCode(api, created.id, { challengeId: 'x', code: '000000' }));
    expect(contactPhoneProblem(premature, 'code')).toBe('codeWrong');
    const challenge = await requestContactCode(api, '0912 345 678');
    expect(challenge).toMatchObject({ phone: '+84912345678' });
    expect(challenge.expiresAt).toBeGreaterThan(Date.now());
    const wrong = await refusal(verifyContactCode(api, created.id, { challengeId: challenge.challengeId, code: '111111' }));
    expect(wrong.hasReason('invalidCode')).toBe(true);
    expect(contactPhoneProblem(wrong, 'code')).toBe('codeWrong');
    expect(await verifyContactCode(api, created.id, { challengeId: challenge.challengeId, code: MOCK_CONTACT_CODE })).toMatchObject({ verified: true });
    expect((await fetchContactPhones(api))[0].verified).toBe(true);
    // A number verified earlier is verified when it is saved again.
    expect((await createContactPhone(api, body({ contactType: 'NOTIFICATION' }))).verified).toBe(true);
  });

  it('refuses a link to a number that was never verified (409)', async () => {
    signIn();
    const api = client();
    const created = await createContactPhone(api, body());
    const linked = await refusal(api.post(`/customers/${encodeURIComponent(useSessionStore.getState().customerId)}/contact-phones/${created.id}/phone-verification`));
    expect(contactPhoneProblem(linked, 'link')).toBe('notVerified');
  });

  it('maps the code limits: too many sends (429), Zalo down (503), a wrong number (400), three wrong codes', async () => {
    signIn();
    const api = client();
    await requestContactCode(api, '0912345678');
    await requestContactCode(api, '0912345678');
    expect(contactPhoneProblem(await refusal(requestContactCode(api, '0912345678')), 'code-request')).toBe('tooMany');
    expect(contactPhoneProblem(await refusal(requestContactCode(api, MOCK_CONTACT_UNDELIVERABLE_PHONE)), 'code-request')).toBe('unavailable');
    expect(contactPhoneProblem(await refusal(requestContactCode(api, '12345')), 'code-request')).toBe('invalid');
    const challenge = await requestContactCode(api, '0912345671');
    for (let i = 0; i < 3; i += 1) await refusal(verifyContactCode(api, 'any', { challengeId: challenge.challengeId, code: '111111' }));
    const dead = await refusal(verifyContactCode(api, 'any', { challengeId: challenge.challengeId, code: MOCK_CONTACT_CODE }));
    expect(contactPhoneProblem(dead, 'code')).toBe('codeWrong');
  });

  it('words an expired code (410) and a replayed one (409)', () => {
    expect(contactPhoneProblem({ status: 410, kind: 'conflict' }, 'code')).toBe('codeExpired');
    expect(contactPhoneProblem({ status: 409, kind: 'conflict' }, 'code')).toBe('codeUsed');
    expect(contactPhoneProblem({ status: 500, kind: 'server' }, 'update')).toBe('failed');
    expect(contactPhoneProblem(null)).toBeNull();
  });
});

describe('useContactPhones', () => {
  it('reads nothing signed out, then lists and adds', async () => {
    const api = client();
    const { result, rerender } = renderHook(() => useContactPhones(), { wrapper: wrapperFor(api) });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.phones).toEqual([]);
    act(() => signIn());
    rerender();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => { await result.current.create(body()); });
    await waitFor(() => expect(result.current.phones).toHaveLength(1));
    await act(async () => { await refusal(result.current.create(body({ phone: '+84912345679' }))); await refusal(result.current.create(body({ phone: '+84912345670' }))); });
    await waitFor(() => expect(result.current.saveProblem).toBe('limit'));
    expect(result.current.phones).toHaveLength(2);
  });
});
