import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, MOCK_CONTACT_CODE, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// The buyer's contact phones (E12-T03; ADR-034 D3) against the mock of the built store routes and the IAM phone verification.
const zalo = { getAccessToken: async () => 'zat_lan', getPhoneToken: async () => 'pht_900000123', saveImage: async () => {}, openChat: vi.fn(async () => {}) };

function renderAt(path = '/account/contact-phones') {
  const calls = [];
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(async (url, init) => {
    calls.push({ key: `${init?.method ?? 'GET'} ${new URL(String(url), 'http://x').pathname.replace(/^\/api/, '')}`, body: init?.body ? JSON.parse(init.body) : null });
    return mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo} />);
  return { ...view, router, calls };
}

beforeEach(() => {
  localStorage.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

const section = (name) => screen.findByRole('region', { name });

async function add(user, region, { name, phone, primary = false }) {
  await user.click(within(region).getByRole('button', { name: 'Thêm số' }));
  const form = await within(region).findByRole('form');
  await user.type(within(form).getByLabelText('Tên người liên hệ'), name);
  await user.type(within(form).getByLabelText('Số điện thoại'), phone);
  if (primary) await user.click(within(form).getByLabelText('Đặt làm số chính'));
  await user.click(within(form).getByRole('button', { name: 'Lưu số liên hệ' }));
  await within(region).findByText(name);
}

describe('zalo-app contact phones (E12-T03)', () => {
  it('asks a signed-out buyer to sign in and reads nothing', async () => {
    const { calls } = renderAt();
    expect(await screen.findByText('Đăng nhập để quản lý số liên hệ')).toBeTruthy();
    expect(calls.filter((c) => c.key.includes('contact-phones'))).toEqual([]);
  });

  it('adds numbers in +84 form with the unverified badge, stops at two per type, and keeps one primary', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    const { container, calls } = renderAt();
    const emergency = await section('Liên hệ khẩn cấp');
    expect(within(emergency).getByText('Chưa có số nào.')).toBeTruthy();
    await add(user, emergency, { name: 'Mẹ', phone: '0912 345 678' });
    expect(within(emergency).getByText('+84 912 345 678')).toBeTruthy();
    expect(within(emergency).getByText('Số chính')).toBeTruthy();
    expect(within(emergency).getByText('Chưa xác minh')).toBeTruthy();
    expect(calls.find((c) => c.key === 'POST /customers/cus_mock_1/contact-phones').body).toEqual({ contactType: 'EMERGENCY', name: 'Mẹ', phone: '+84912345678' });
    await add(user, emergency, { name: 'Bố', phone: '0912345679' });
    expect(within(emergency).queryByRole('button', { name: 'Thêm số' })).toBeNull();
    expect(within(emergency).getByText(/Đã đủ 2 số/)).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);

    await user.click(within(emergency).getByRole('button', { name: 'Đặt làm số chính: Bố' }));
    await waitFor(() => expect(within(emergency).queryByRole('button', { name: 'Đặt làm số chính: Bố' })).toBeNull());
    expect(within(emergency).getAllByText('Số chính')).toHaveLength(1);
    // The other type has its own two.
    const notification = await section('Nhận thông báo quan trọng');
    expect(within(notification).getByRole('button', { name: 'Thêm số' })).toBeTruthy();
  });

  it('checks the form before sending and words the store refusals', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    const { calls } = renderAt();
    const emergency = await section('Liên hệ khẩn cấp');
    await user.click(within(emergency).getByRole('button', { name: 'Thêm số' }));
    const form = await within(emergency).findByRole('form');
    await user.click(within(form).getByRole('button', { name: 'Lưu số liên hệ' }));
    expect((await within(form).findByRole('alert')).textContent).toMatch(/nhập tên người liên hệ/);
    await user.type(within(form).getByLabelText('Tên người liên hệ'), 'Mẹ');
    await user.type(within(form).getByLabelText('Số điện thoại'), '12345');
    await user.click(within(form).getByRole('button', { name: 'Lưu số liên hệ' }));
    expect((await within(form).findByRole('alert')).textContent).toMatch(/số điện thoại di động Việt Nam/);
    expect(calls.some((c) => c.key.startsWith('POST /customers'))).toBe(false);
  });

  it('edits a number and deletes one after a confirmation', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    renderAt();
    const emergency = await section('Liên hệ khẩn cấp');
    await add(user, emergency, { name: 'Mẹ', phone: '0912345678' });
    await user.click(within(emergency).getByRole('button', { name: 'Sửa Mẹ' }));
    const form = await within(emergency).findByRole('form', { name: 'Sửa số liên hệ' });
    await user.clear(within(form).getByLabelText('Tên người liên hệ'));
    await user.type(within(form).getByLabelText('Tên người liên hệ'), 'Mẹ yêu');
    await user.click(within(form).getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await within(emergency).findByText('Mẹ yêu')).toBeTruthy();
    await user.click(within(emergency).getByRole('button', { name: 'Xóa Mẹ yêu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Xóa số liên hệ?' });
    await user.click(within(dialog).getByRole('button', { name: 'Xóa số' }));
    await waitFor(() => expect(within(emergency).getByText('Chưa có số nào.')).toBeTruthy());
  });

  it('verifies a number by code: a wrong code counts down, the right one clears the badge', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    const { calls } = renderAt();
    const emergency = await section('Liên hệ khẩn cấp');
    await add(user, emergency, { name: 'Mẹ', phone: '0912345678' });
    await user.click(within(emergency).getByRole('button', { name: 'Xác minh Mẹ' }));
    const panel = await within(emergency).findByRole('form', { name: 'Xác minh số +84 912 345 678' });
    await user.click(within(panel).getByRole('button', { name: 'Gửi mã' }));
    const code = await within(panel).findByLabelText(/^Mã xác nhận gửi đến/);
    expect(calls.find((c) => c.key === 'POST /auth/phone-verification').body).toEqual({ phoneNumber: '+84912345678', kind: 'CONTACT' });
    await user.type(code, '111111');
    await user.click(within(panel).getByRole('button', { name: 'Xác minh' }));
    expect((await within(panel).findByRole('alert')).textContent).toMatch(/Bạn còn 2 lần thử/);
    await user.type(within(panel).getByLabelText(/^Mã xác nhận gửi đến/), MOCK_CONTACT_CODE);
    await user.click(within(panel).getByRole('button', { name: 'Xác minh' }));
    await waitFor(() => expect(within(emergency).queryByText('Chưa xác minh')).toBeNull());
    expect(within(emergency).getByText('Đã xác minh')).toBeTruthy();
    expect(calls.filter((c) => c.key.endsWith('/phone-verification') && c.key.includes('/customers/')).length).toBe(1);
  });

  it('says so when too many codes were asked', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    renderAt();
    const emergency = await section('Liên hệ khẩn cấp');
    await add(user, emergency, { name: 'Mẹ', phone: '0912345678' });
    // The mock allows two sends per number in five minutes; the third is refused with 429.
    for (let i = 0; i < 2; i += 1) {
      await user.click(within(emergency).getByRole('button', { name: 'Xác minh Mẹ' }));
      const panel = await within(emergency).findByRole('form', { name: /^Xác minh số/ });
      await user.click(within(panel).getByRole('button', { name: 'Gửi mã' }));
      await within(panel).findByLabelText(/^Mã xác nhận gửi đến/);
      await user.click(within(panel).getByRole('button', { name: 'Đóng' }));
    }
    await user.click(within(emergency).getByRole('button', { name: 'Xác minh Mẹ' }));
    const panel = await within(emergency).findByRole('form', { name: /^Xác minh số/ });
    await user.click(within(panel).getByRole('button', { name: 'Gửi mã' }));
    expect((await within(panel).findByRole('alert')).textContent).toMatch(/quá nhiều lần/);
  });

  it('is reached from the account page', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    renderAt('/account');
    await user.click(await screen.findByRole('link', { name: 'Quản lý số liên hệ' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Số điện thoại liên hệ' })).toBeTruthy();
  });
});
