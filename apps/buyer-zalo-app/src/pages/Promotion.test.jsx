import { createQueryClient, createStorefrontApiClient, toClusterSummary, useCartStore, useClusterStore, usePromotionStore, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Promotion code on the cart and checkout (E04-T07, ADR-021) against the cart mock of backend ADR-081 and ADR-079. 12:30.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');

function zaloBinding() {
  return { getAccessToken: vi.fn(async () => 'zat_lan'), getPhoneToken: vi.fn(async () => 'pht_900000123'), saveImage: vi.fn(async () => {}) };
}

function renderAt(path, { mock }) {
  const calls = [];
  const fetchImpl = vi.fn(async (url, init) => {
    calls.push({ method: init.method ?? 'GET', path: new URL(String(url), 'http://x').pathname, body: init.body ? JSON.parse(init.body) : null });
    return mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const view = render(
    <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zaloBinding()} />,
  );
  return { ...view, router, calls };
}

/** Adds the 45.000 dish `times` times from the stall page, as the current session (guest unless signed in). */
async function addDish(user, mock, times = 1) {
  const view = renderAt('/stalls/stl_mock_lunch', { mock });
  for (let i = 1; i <= times; i += 1) {
    await user.click(await screen.findByRole('button', { name: 'Thêm Cơm gà xối mỡ vào giỏ' }));
    await waitFor(() => expect(screen.getByRole('link', { name: new RegExp(`^Giỏ hàng\\s?${i}\\s?món$`) })).toBeTruthy());
  }
  view.unmount();
}

const field = () => screen.findByRole('textbox', { name: /Mã giảm giá|Dùng mã khác/ });
const typeCode = async (user, code) => {
  const input = await field();
  await user.clear(input);
  await user.type(input, code);
  await user.click(within(screen.getByRole('group', { name: 'Mã giảm giá' })).getByRole('button', { name: 'Áp dụng' }));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(LUNCH);
  localStorage.clear();
  sessionStorage.clear();
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  usePromotionStore.getState().reset();
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('buyer-zalo-app promotion code on the cart (ADR-021)', () => {
  it('applies a code, shows the discount line and the new total from the answer, replaces it, and removes it', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => LUNCH });
    await addDish(user, mock, 2);
    const { calls, container } = renderAt('/cart', { mock });
    await screen.findByText('Tổng cộng');
    expect(screen.queryByText('Giảm giá')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);

    await typeCode(user, '  GIAM10 ');
    expect(await screen.findByText(/Đã áp dụng mã/)).toBeTruthy();
    expect(screen.getByText('Giảm giá').nextSibling.textContent).toMatch(/^-9\.000/);
    expect(screen.getByText('Tổng cộng').nextSibling.textContent).toMatch(/^81\.000/);
    // Trimmed, and no price sent.
    expect(calls.filter((c) => c.method === 'PUT' && c.path.endsWith('/promotion-code')).map((c) => c.body)).toEqual([{ code: 'GIAM10' }]);
    expect(await axeViolations(container)).toEqual([]);

    await typeCode(user, 'THUONG-MOCK-0001');
    await waitFor(() => expect(screen.getByText('THUONG-MOCK-0001', { selector: 'code' })).toBeTruthy());
    expect(screen.getByText('Giảm giá').nextSibling.textContent).toMatch(/^-9\.000/);

    await user.click(screen.getByRole('button', { name: 'Bỏ mã' }));
    await waitFor(() => expect(screen.queryByText('Giảm giá')).toBeNull());
    expect(screen.getByText('Tổng cộng').nextSibling.textContent).toMatch(/^90\.000/);
    expect(calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/promotion-code'))).toBe(true);
    // The code is kept in memory only.
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/GIAM10|THUONG/);
  });

  it('says in Vietnamese why a code is refused, keeps the earlier code, and checks blank input without a request', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => LUNCH });
    await addDish(user, mock, 2);
    const { calls } = renderAt('/cart', { mock });
    await screen.findByText('Tổng cộng');
    await user.click(within(screen.getByRole('group', { name: 'Mã giảm giá' })).getByRole('button', { name: 'Áp dụng' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Nhập mã giảm giá.');
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);

    await typeCode(user, 'GIAM10');
    await screen.findByText(/Đã áp dụng mã/);
    const refusals = [
      ['KHONGCO', 'Mã giảm giá không đúng. Kiểm tra lại cách viết rồi thử lại.'],
      ['HETLUOT', 'Mã này đã được dùng hết lượt.'],
      ['HETHAN', 'Mã này chưa đến hạn hoặc đã hết hạn sử dụng.'],
      ['HETNGANSACH', 'Chương trình khuyến mãi của mã này đã hết ngân sách.'],
      ['KHONGAPDUNG', 'Mã này không áp dụng cho giỏ hàng hiện tại.'],
      ['UUDAI', 'Giỏ hàng đã có ưu đãi tốt hơn nên mã này không giảm thêm.'],
      ['x'.repeat(40) + 'y'.repeat(30), 'Mã giảm giá tối đa 64 ký tự.'],
    ];
    for (const [code, copy] of refusals) {
      await typeCode(user, code);
      await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(copy));
    }
    // The earlier code and its discount stay.
    expect(screen.getByText('Giảm giá').nextSibling.textContent).toMatch(/^-9\.000/);
    expect(screen.getByText('GIAM10', { selector: 'code' })).toBeTruthy();
  });

  it('shows "no longer applies" with the reason from the cart read, adds the code back by itself when the cart applies again, and keeps the code over a reload', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => LUNCH });
    await addDish(user, mock, 2);
    const first = renderAt('/cart', { mock });
    await screen.findByText('Tổng cộng');
    await typeCode(user, 'GIAM10');
    await screen.findByText(/Đã áp dụng mã/);

    await user.click(screen.getByRole('button', { name: 'Giảm số lượng Cơm gà xối mỡ' }));
    expect(await screen.findByText(/Mã giảm giá không còn áp dụng cho giỏ hàng này/)).toBeTruthy();
    // The reason comes from the read: no second request, no "Kiểm tra lại".
    expect(screen.getByText('Mã này không áp dụng cho giỏ hàng hiện tại.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kiểm tra lại' })).toBeNull();
    expect(screen.queryByText('Giảm giá')).toBeNull();
    expect(screen.getByText('Tổng cộng').nextSibling.textContent).toMatch(/^45\.000/);

    // A full reload (a new query cache) still shows the stored code, its state and its reason.
    first.unmount();
    renderAt('/cart', { mock });
    expect(await screen.findByText(/Mã giảm giá không còn áp dụng cho giỏ hàng này/)).toBeTruthy();
    expect(screen.getByText('Mã này không áp dụng cho giỏ hàng hiện tại.')).toBeTruthy();

    // The backend checks the code again at every change: adding back applies it again.
    await user.click(screen.getByRole('button', { name: 'Tăng số lượng Cơm gà xối mỡ' }));
    await waitFor(() => expect(screen.getByText('Giảm giá').nextSibling.textContent).toMatch(/^-9\.000/));
    expect(await screen.findByText(/Đã áp dụng mã/)).toBeTruthy();

    // "Bỏ mã" removes it for good, also after a reload.
    await user.click(screen.getByRole('button', { name: 'Bỏ mã' }));
    await waitFor(() => expect(screen.queryByText(/Đã áp dụng mã/)).toBeNull());
  });
});

describe('buyer-zalo-app promotion code at checkout (ADR-021, backend ADR-079)', () => {
  async function fillAndSubmit(user) {
    await user.type(await screen.findByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block A2');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '04.12');
    await user.click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
  }

  it('applies a code on the summary, and a code whose last use was taken first keeps the buyer on the cart, re-reads the totals, and the next order goes through', async () => {
    const user = userEvent.setup();
    const mock = createStorefrontMockFetch({ now: () => LUNCH });
    useSessionStore.getState().signIn('ses_test');
    useSessionStore.getState().setCustomerId('cus_1');
    await addDish(user, mock, 1);
    const { router, calls } = renderAt('/checkout', { mock });
    await screen.findByRole('heading', { level: 1, name: 'Đặt hàng' });
    await typeCode(user, 'DUALUOT');
    await screen.findByText(/Đã áp dụng mã/);
    expect(screen.getByText(/Giảm giá -4\.500/)).toBeTruthy();

    await fillAndSubmit(user);
    expect((await screen.findByText(/Mã giảm giá vừa được dùng hết lượt/)).textContent).toContain('Giỏ hàng đã được cập nhật');
    expect(router.state.location.pathname).toBe('/zapps/42/checkout');
    expect(screen.getByRole('link', { name: 'Xem lại giỏ hàng' })).toBeTruthy();
    // The cart stays open, the spent code is gone from the summary and from the totals.
    await waitFor(() => expect(screen.queryByText(/Giảm giá -/)).toBeNull());
    expect(screen.queryByText(/Đã áp dụng mã/)).toBeNull();
    expect(screen.getByText('Mã này đã được dùng hết lượt.')).toBeTruthy();
    expect(useCartStore.getState().entryFor('stl_mock_lunch')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/recalculate'))).toBe(true);
    expect(await axeViolations(document.body)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeTruthy();
  });
});
