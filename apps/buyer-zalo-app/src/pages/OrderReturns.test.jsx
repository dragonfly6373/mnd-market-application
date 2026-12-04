import { createQueryClient, createStorefrontApiClient, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_RETURN_CLOSED_ORDER, MOCK_RETURN_INSPECTED_ORDER, MOCK_RETURN_PARTIAL_ORDER, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Order returns on the order detail (E09-T02, E09-T03; ADR-029) against the return mock that follows the built store routes.
const zalo = { getAccessToken: async () => 'zat_lan', getPhoneToken: async () => 'pht_900000123', saveImage: async () => {}, openChat: vi.fn(async () => {}) };

function renderAt(path) {
  const calls = [];
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(async (url, init) => {
    const parsed = new URL(String(url), 'http://x');
    calls.push({ key: `${init?.method ?? 'GET'} ${parsed.pathname.replace(/^\/api/, '')}`, body: init?.body ? JSON.parse(init.body) : null });
    return mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo} />);
  return { ...view, router, calls };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useSessionStore.getState().signIn('id-token-1');
});
afterEach(() => vi.restoreAllMocks());

describe('buyer-zalo-app order returns (E09)', () => {
  it('requests a return, lists it and cancels it while nothing was inspected', async () => {
    const user = userEvent.setup();
    const { container, calls } = renderAt('/orders/order_mock_past_1');
    const section = await screen.findByRole('region', { name: 'Trả hàng' });
    expect(await within(section).findByText(/trong 7 ngày kể từ ngày nhận hàng/)).toBeTruthy();
    expect(within(section).queryByRole('list')).toBeNull();
    await user.click(within(section).getByRole('button', { name: 'Yêu cầu trả hàng' }));

    await user.click(within(section).getByRole('button', { name: 'Gửi yêu cầu trả hàng' }));
    expect((await within(section).findByRole('alert')).textContent).toMatch(/chọn ít nhất một sản phẩm/);
    const quantity = within(section).getByLabelText(/^Số lượng trả:/);
    expect(quantity.max).toBe('2');
    await user.type(quantity, '3');
    await user.click(within(section).getByRole('button', { name: 'Gửi yêu cầu trả hàng' }));
    expect((await within(section).findByRole('alert')).textContent).toMatch(/không vượt quá số lượng còn có thể trả/);
    expect(calls.some((c) => c.key === 'POST /me/orders/order_mock_past_1/returns')).toBe(false);

    await user.clear(quantity);
    await user.type(quantity, '1');
    await user.selectOptions(within(section).getByLabelText(/^Lý do trả/), 'retrsn_damaged');
    await user.type(within(section).getByLabelText(/^Ghi chú/), '  Hộp bị móp ');
    expect(await axeViolations(container)).toEqual([]);
    await user.click(within(section).getByRole('button', { name: 'Gửi yêu cầu trả hàng' }));
    expect(await within(section).findByText('Đã gửi yêu cầu')).toBeTruthy();
    const list = within(section).getAllByRole('list')[0];
    expect(within(list).getByText(/× 1 — Hàng bị hư hỏng/)).toBeTruthy();
    const sent = calls.find((c) => c.key === 'POST /me/orders/order_mock_past_1/returns').body;
    expect(sent.lines).toEqual([{ lineItemId: 'order_mock_past_1:var_mock_06_1', quantity: 1, reasonId: 'retrsn_damaged', note: 'Hộp bị móp' }]);
    expect(JSON.stringify(sent)).not.toMatch(/price|amount/i);
    expect(within(section).getByText(/Tiền được hoàn về phương thức thanh toán ban đầu/)).toBeTruthy();

    await user.click(within(section).getByRole('button', { name: /^Hủy yêu cầu trả hàng/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Hủy yêu cầu trả hàng?' });
    await user.click(within(dialog).getByRole('button', { name: 'Hủy yêu cầu' }));
    expect(await within(section).findByText('Đã hủy')).toBeTruthy();
    expect(within(section).queryByRole('button', { name: /^Hủy yêu cầu trả hàng/ })).toBeNull();
    expect(calls.filter((c) => c.key.startsWith('POST /me/returns/')).length).toBe(1);
  });

  it('shows an inspected return with its refund and no cancel, and a partly received one', async () => {
    const { unmount } = renderAt(`/orders/${MOCK_RETURN_INSPECTED_ORDER}`);
    let section = await screen.findByRole('region', { name: 'Trả hàng' });
    expect(await within(section).findByText('Đã nhận hàng trả')).toBeTruthy();
    expect(within(section).getByText(/Đã hoàn 45\.000/)).toBeTruthy();
    expect(within(section).queryByRole('button', { name: /^Hủy yêu cầu/ })).toBeNull();
    unmount();
    renderAt(`/orders/${MOCK_RETURN_PARTIAL_ORDER}`);
    section = await screen.findByRole('region', { name: 'Trả hàng' });
    expect(await within(section).findByText('Đã nhận một phần')).toBeTruthy();
    expect(within(section).getByText(/đã nhận 1/)).toBeTruthy();
    expect(within(section).queryByRole('button', { name: /^Hủy yêu cầu/ })).toBeNull();
  });

  it('explains a closed window and hides the action', async () => {
    const user = userEvent.setup();
    renderAt(`/orders/${MOCK_RETURN_CLOSED_ORDER}`);
    const section = await screen.findByRole('region', { name: 'Trả hàng' });
    await user.click(await within(section).findByRole('button', { name: 'Yêu cầu trả hàng' }));
    await user.type(within(section).getByLabelText(/^Số lượng trả:/), '1');
    await user.click(within(section).getByRole('button', { name: 'Gửi yêu cầu trả hàng' }));
    await waitFor(() => expect(within(section).getByRole('alert').textContent).toMatch(/Đã quá 7 ngày/));
    expect(within(section).queryByRole('button', { name: 'Yêu cầu trả hàng' })).toBeNull();
    expect(within(section).queryByRole('button', { name: 'Gửi yêu cầu trả hàng' })).toBeNull();
  });

  it('shows nothing for an order that is not completed, and reads no returns for it', async () => {
    const { calls } = renderAt('/orders/order_mock_paid');
    await screen.findByRole('heading', { name: /Đơn hàng #1001/ });
    await screen.findByRole('region', { name: 'Trò chuyện với gian hàng' });
    expect(screen.queryByRole('region', { name: 'Trả hàng' })).toBeNull();
    expect(calls.some((c) => c.key.endsWith('/returns'))).toBe(false);
  });
});
