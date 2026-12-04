import { createQueryClient, createStorefrontApiClient, useSessionStore } from '@mnd-market/shared-logic';
import { createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// My orders (E02-T10; Storefront SAD §4 J7; ADR-003 D5) against the order mock (built E08-T06-B and E19-T04 shapes).
const json = (data, status = 200, meta = null) => new Response(JSON.stringify({ data, meta, errors: status < 400 ? [] : [{ code: 'X', message: 'x' }] }), { status, headers: { 'Content-Type': 'application/json' } });

/** `overrides` maps a path to a response maker; anything else goes to the mock backend. */
function renderAt(path, { overrides = {} } = {}) {
  const calls = [];
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(async (url, init) => {
    const parsed = new URL(String(url), 'http://x');
    calls.push(`${parsed.pathname}${parsed.search}`);
    const override = overrides[parsed.pathname];
    return override ? override(parsed, init) : mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = createQueryClient({ queries: { retryDelay: 0 } });
  const view = render(<App router={router} queryClient={queryClient} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />);
  return { ...view, router, calls, queryClient };
}

const rows = () => within(screen.getByRole('list', { name: 'Đơn hàng' })).getAllByRole('link');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useSessionStore.getState().signIn('id-token-1');
});

afterEach(() => vi.restoreAllMocks());

describe('buyer-web order list (E02-T10)', () => {
  it('lists the orders newest first with their stall names, and loads the next page', async () => {
    const user = userEvent.setup();
    const { calls, container } = renderAt('/orders');
    expect(await screen.findByRole('heading', { level: 1, name: 'Đơn hàng của tôi' })).toBeTruthy();
    await waitFor(() => expect(rows()).toHaveLength(20));
    await waitFor(() => expect(rows()[0].textContent).toContain('Cơm Nhà Lan'));
    expect(rows()[0].textContent).toMatch(/^Đơn hàng #1002Cơm Nhà Lan12:32 23\/11\/2026Đã huỷ45\.000/);
    expect(rows()[0].getAttribute('href')).toBe('/orders/order_mock_canceled');
    expect(rows()[1].textContent).toMatch(/^Đơn hàng #1001Cơm Nhà Lan.*Đang chuẩn bị90\.000/);
    // A store that is not a stall (404) leaves the row without a stall name.
    const closed = rows().find((row) => row.getAttribute('href') === '/orders/order_mock_past_4');
    expect(closed.textContent).toMatch(/^Đơn hàng #90412:00 19\/11\/2026/);
    expect(calls.filter((c) => c.startsWith('/api/me/orders?'))).toEqual(['/api/me/orders?page=0&limit=20']);
    // One lookup per store, not per order.
    const lookups = calls.filter((c) => c.startsWith('/api/local-market/stalls?'));
    expect(lookups).toHaveLength(new Set(lookups).size);
    expect(await axeViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    await waitFor(() => expect(rows()).toHaveLength(24));
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull();
    expect(calls).toContain('/api/me/orders?page=1&limit=20');
  });

  it('shows the returns of a completed order in its row, and reads none for an order that is not completed (E13-T01)', async () => {
    const user = userEvent.setup();
    const { calls, container } = renderAt('/orders');
    await waitFor(() => expect(rows()).toHaveLength(20));
    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    await waitFor(() => expect(rows()).toHaveLength(24));
    const row = (id) => rows().find((link) => link.getAttribute('href') === `/orders/${id}`);
    await waitFor(() => expect(row('order_mock_past_8').textContent).toMatch(/Yêu cầu trả hàng #\d+Đã nhận hàng trả/));
    await waitFor(() => expect(row('order_mock_past_16').textContent).toMatch(/Đã nhận một phần/));
    expect(row('order_mock_past_1').textContent).not.toContain('trả hàng');
    expect(calls).toContain('/api/me/orders/order_mock_past_8/returns');
    expect(calls.some((c) => c.startsWith('/api/me/orders/order_mock_canceled/returns'))).toBe(false);
    expect(calls.some((c) => c.startsWith('/api/me/orders/order_mock_1/returns'))).toBe(false);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('opens an order from its row', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/orders');
    await waitFor(() => expect(rows()).toHaveLength(20));
    await user.click(rows()[1]);
    // Lazy routes: the location changes once the page module has loaded.
    await waitFor(() => expect(router.state.location.pathname).toBe('/orders/order_mock_paid'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Đơn hàng #1001' })).toBeTruthy();
  });

  it('asks a signed-out buyer to sign in and requests nothing; the same on a 403', async () => {
    useSessionStore.getState().signOut();
    const first = renderAt('/orders');
    const page = await screen.findByRole('region', { name: 'Đơn hàng của tôi' });
    expect(within(page).getByRole('link', { name: 'Đăng nhập' }).getAttribute('href')).toBe('/sign-in?returnTo=%2Forders');
    expect(first.calls.some((c) => c.includes('/me/orders'))).toBe(false);
    first.unmount();

    useSessionStore.getState().signIn('id-token-1');
    renderAt('/orders', { overrides: { '/api/me/orders': () => json(null, 403) } });
    expect(await screen.findByText('Đăng nhập để xem đơn hàng')).toBeTruthy();
  });

  it('shows an empty list with a way home, and an error with retry', async () => {
    const user = userEvent.setup();
    const empty = renderAt('/orders', { overrides: { '/api/me/orders': () => json([], 200, { total: 0, page: 0, limit: 20 }) } });
    expect(await screen.findByText('Bạn chưa có đơn hàng nào')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Về trang chủ' }).getAttribute('href')).toBe('/');
    empty.unmount();

    let failing = true;
    renderAt('/orders', { overrides: { '/api/me/orders': () => (failing ? json(null, 503) : json([], 200, { total: 0, page: 0, limit: 20 })) } });
    expect(await screen.findByText('Hệ thống đang bận', {}, { timeout: 3000 })).toBeTruthy();
    failing = false;
    await user.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(await screen.findByText('Bạn chưa có đơn hàng nào')).toBeTruthy();
  });

  it('shows an unknown status as "Đang xử lý" and warns in development with the value only', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const row = { id: 'ord_odd', displayId: '77', storeId: 'st_mock_lunch', status: 'pending', buyerStatus: 'teleported', currencyCode: 'VND', total: 1000, itemCount: 1, createdAt: '2026-11-23T05:00:00Z' };
    renderAt('/orders', { overrides: { '/api/me/orders': () => json([row], 200, { total: 1, page: 0, limit: 20 }) } });
    await waitFor(() => expect(rows()[0].textContent).toContain('Đang xử lý'));
    expect(warn).toHaveBeenCalledWith('Unknown buyerStatus: "teleported"');
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/ord_odd|77|st_mock_lunch/);
  });

  it('opens from the account menu, and drops every order query when the session ends', async () => {
    const user = userEvent.setup();
    const { router, queryClient } = renderAt('/orders/order_mock_paid');
    expect(await screen.findByText('Giao tận nơi: Block A2, 04.12')).toBeTruthy();
    const header = screen.getByRole('banner');
    await user.click(within(header).getByText('Tài khoản'));
    await user.click(within(header).getByRole('link', { name: 'Đơn hàng của tôi' }));
    // Lazy routes: the location changes once the page module has loaded.
    await waitFor(() => expect(router.state.location.pathname).toBe('/orders'));
    expect(header.querySelector('details').open).toBe(false);
    await waitFor(() => expect(rows()).toHaveLength(20));
    expect(queryClient.getQueryCache().findAll({ queryKey: ['order'] }).length).toBeGreaterThan(1);
    expect(JSON.stringify(queryClient.getQueryCache().findAll({ queryKey: ['order', 'list'] }).map((q) => q.queryKey))).not.toMatch(/Block|04\.12|token/);

    act(() => useSessionStore.getState().signOut());
    expect(await screen.findByText('Đăng nhập để xem đơn hàng')).toBeTruthy();
    // Only the signed-out screen's disabled list query remains, empty: no order, address or payee is kept.
    expect(queryClient.getQueryCache().findAll({ queryKey: ['order'] }).map((q) => [q.queryKey, q.state.data])).toEqual([[['order', 'list', {}], undefined]]);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/Block A2|04\.12|order_mock/);
  });
});

describe('buyer-web order detail (E02-T10)', () => {
  it('shows the Zalo hint with the stall of an opted-in stall, and none otherwise (E02-T11; ADR-003 D6)', async () => {
    const HINT = 'Liên hệ gian hàng qua Zalo trong ứng dụng MND Market trên Zalo';
    const { container, unmount } = renderAt('/orders/order_mock_past_2');
    expect(await within(await screen.findByRole('region', { name: 'Gian hàng' })).findByText(HINT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /zalo/i })).toBeNull();
    expect(container.innerHTML).not.toContain('zl_mock_8841027');
    unmount();
    renderAt('/orders/order_mock_paid');
    expect(await screen.findByText('Block B, Kiot 03')).toBeTruthy();
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it('shows the order with its stall, lines, total, the buyer’s address and no cancel button', async () => {
    const { container, calls } = renderAt('/orders/order_mock_paid');
    expect(await screen.findByRole('heading', { level: 1, name: 'Đơn hàng #1001' })).toBeTruthy();
    expect(screen.getByText('Đang chuẩn bị')).toBeTruthy();
    expect(await screen.findByText('Block B, Kiot 03')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Gian hàng' }).textContent).toContain('Cơm Nhà Lan');
    expect(within(screen.getByRole('region', { name: 'Món đã đặt' })).getByText('Cơm gà xối mỡ')).toBeTruthy();
    expect(screen.getByText('Giao tận nơi: Block A2, 04.12')).toBeTruthy();
    expect(screen.getByText('Cần huỷ hoặc thay đổi đơn hàng? Vui lòng liên hệ trực tiếp gian hàng.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /huỷ/i })).toBeNull();
    // Already paid: no link to the transfer details.
    expect(screen.queryByRole('link', { name: /chuyển khoản/ })).toBeNull();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Đơn hàng của tôi' }).getAttribute('href')).toBe('/orders');
    // The address's name and phone are never shown.
    expect(document.body.textContent).not.toMatch(/Nguyễn|Mẫu|\+849/);
    expect(calls).toContain('/api/local-market/stalls?storeId=st_mock_lunch');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('still shows the order when its store is not a stall (404)', async () => {
    renderAt('/orders/order_mock_past_4');
    expect(await screen.findByRole('heading', { level: 1, name: 'Đơn hàng #904' })).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Món đã đặt')).toBeTruthy());
    expect(screen.queryByRole('region', { name: 'Gian hàng' })).toBeNull();
    expect(screen.getByText('Đang chuẩn bị')).toBeTruthy();
  });

  it('links a VietQR order awaiting payment to its instructions, and the payment screen back to the order', async () => {
    const user = userEvent.setup();
    const order = { id: 'ord_1', displayId: '1041', storeId: 'st_mock_lunch', currencyCode: 'VND', totals: { currencyCode: 'VND', total: 90000 }, items: [], payment: { providerId: 'vietqr_direct', state: 'pending_collection' }, buyerStatus: 'awaiting_payment_confirmation', fulfillment: { mode: 'PICKUP', state: 'not_fulfilled' }, createdAt: '2026-11-23T05:00:00Z' };
    const { router } = renderAt('/orders/ord_1', { overrides: { '/api/me/orders/ord_1': () => json(order), '/api/orders/ord_1/payment-instructions': () => json(null, 404) } });
    const link = await screen.findByRole('link', { name: 'Xem thông tin chuyển khoản' });
    expect(link.getAttribute('href')).toBe('/orders/ord_1/payment');
    expect(await screen.findByText('Tự đến lấy tại Block B, Kiot 03')).toBeTruthy();
    await user.click(link);
    // Lazy routes: the location changes once the page module has loaded.
    await waitFor(() => expect(router.state.location.pathname).toBe('/orders/ord_1/payment'));
    const back = await screen.findByRole('link', { name: 'Xem chi tiết đơn hàng' });
    expect(back.getAttribute('href')).toBe('/orders/ord_1');
  });

  it('shows not found for an unknown order, and asks a signed-out buyer to sign in with the way back', async () => {
    const first = renderAt('/orders/order_unknown');
    expect(await screen.findByText('Không tìm thấy đơn hàng')).toBeTruthy();
    first.unmount();

    useSessionStore.getState().signOut();
    const second = renderAt('/orders/order_mock_paid');
    const page = await screen.findByRole('region', { name: 'Chi tiết đơn hàng' });
    expect(within(page).getByRole('link', { name: 'Đăng nhập' }).getAttribute('href')).toBe('/sign-in?returnTo=%2Forders%2Forder_mock_paid');
    expect(second.calls.some((c) => c.includes('/me/orders'))).toBe(false);
  });
});

describe('seller rating on the order (E03-T03; ADR-015 D4)', () => {
  it('rates a completed delivery, then edits and withdraws it', async () => {
    const user = userEvent.setup();
    const { calls, container } = renderAt('/orders/order_mock_past_1');
    expect(await screen.findByRole('heading', { level: 2, name: 'Đánh giá quán' })).toBeTruthy();
    expect(await screen.findByText('Tốc độ giao hàng')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Gửi đánh giá' }));
    expect(screen.getByRole('alert').textContent).toBe('Vui lòng chọn số sao.');
    await user.click(screen.getAllByRole('radio', { name: '5 sao' })[0]);
    await user.click(screen.getByRole('button', { name: 'Gửi đánh giá' }));
    expect(await screen.findByRole('button', { name: 'Sửa' })).toBeTruthy();
    expect(screen.getByText('5 trên 5')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Sửa' }));
    await user.click(screen.getAllByRole('radio', { name: '3 sao' })[0]);
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText('3 trên 5')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Xóa đánh giá' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Xóa đánh giá quán?' })).getByRole('button', { name: 'Xóa đánh giá' }));
    expect(await screen.findByRole('button', { name: 'Gửi đánh giá' })).toBeTruthy();
    expect(calls.filter((c) => c.includes('/seller-rating') || c.includes('/seller-ratings')).length).toBeGreaterThanOrEqual(4);
  });

  it('shows no rating block, and reads no rating, for an order that is not completed', async () => {
    const { calls } = renderAt('/orders/order_mock_paid');
    expect(await screen.findByRole('heading', { level: 1, name: 'Đơn hàng #1001' })).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Đang chuẩn bị')).toBeTruthy());
    expect(screen.queryByRole('heading', { name: 'Đánh giá quán' })).toBeNull();
    expect(calls.some((c) => c.includes('seller-rating'))).toBe(false);
  });

  it('keeps the form and says the order was not delivered when the backend refuses (422)', async () => {
    const user = userEvent.setup();
    renderAt('/orders/order_mock_past_1', {
      overrides: { '/api/orders/order_mock_past_1/seller-rating': (_url, init) => json(null, init?.method === 'POST' ? 422 : 404) },
    });
    expect(await screen.findByRole('heading', { level: 2, name: 'Đánh giá quán' })).toBeTruthy();
    await user.click((await screen.findAllByRole('radio', { name: '4 sao' }))[0]);
    await user.click(screen.getByRole('button', { name: 'Gửi đánh giá' }));
    expect(await screen.findByText('Chỉ món đã giao mới đánh giá được.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gửi đánh giá' })).toBeTruthy();
  });
});

describe('line reviews on the order (E03-T04; ADR-015 D5, ADR-018 D2)', () => {
  const BODY = 'Món ngon, giao đúng giờ.';
  const reviewForm = () => within(screen.getByRole('form', { name: /^Đánh giá / }));
  it('reviews a delivered line, edits it, and withdraws it, reading the reviews of the order', async () => {
    const user = userEvent.setup();
    const { calls } = renderAt('/orders/order_mock_past_1');
    const open = await screen.findByRole('button', { name: /^Viết đánh giá cho / });
    expect(calls).toContain('/api/me/reviews?orderId=order_mock_past_1');
    await user.click(open);
    await user.click(reviewForm().getByRole('radio', { name: '4 sao' }));
    await user.type(screen.getByLabelText('Nội dung'), BODY);
    await user.click(reviewForm().getByRole('button', { name: 'Gửi đánh giá' }));
    expect(await screen.findByText(BODY)).toBeTruthy();
    expect(screen.getByText('Bạn đánh giá 4 trên 5')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /^Sửa đánh giá / }));
    await user.click(reviewForm().getByRole('radio', { name: '5 sao' }));
    await user.click(reviewForm().getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText('Bạn đánh giá 5 trên 5')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /^Xóa đánh giá / }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Xóa đánh giá món?' })).getByRole('button', { name: 'Xóa đánh giá' }));
    expect(await screen.findByRole('button', { name: /^Viết đánh giá cho / })).toBeTruthy();
  });

  it('offers no review for an order that is not completed, and reads no reviews', async () => {
    const { calls } = renderAt('/orders/order_mock_paid');
    expect(await screen.findByRole('heading', { level: 1, name: 'Đơn hàng #1001' })).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Đang chuẩn bị')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Viết đánh giá/ })).toBeNull();
    expect(calls.some((c) => c.includes('/me/reviews'))).toBe(false);
  });

  it('says the line was not delivered on 422 (reason unverified) and keeps the typed text', async () => {
    const user = userEvent.setup();
    renderAt('/orders/order_mock_past_1', {
      overrides: { '/api/reviews': () => new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'UNPROCESSABLE_ENTITY', message: 'x', reason: 'unverified' }] }), { status: 422, headers: { 'Content-Type': 'application/json' } }) },
    });
    await user.click(await screen.findByRole('button', { name: /^Viết đánh giá cho / }));
    await user.click(reviewForm().getByRole('radio', { name: '4 sao' }));
    await user.type(screen.getByLabelText('Nội dung'), BODY);
    await user.click(reviewForm().getByRole('button', { name: 'Gửi đánh giá' }));
    expect(await screen.findByText('Chỉ món đã giao mới đánh giá được.')).toBeTruthy();
    expect(screen.getByLabelText('Nội dung').value).toBe(BODY);
  });

  it('shows a stored review of the line with its text, and no form', async () => {
    const user = userEvent.setup();
    const { calls } = renderAt('/orders/order_mock_past_1', {
      overrides: { '/api/me/reviews': () => json([{ id: 'rv_x', orderItemId: 'order_mock_past_1:var_mock_06_1', rating: 3, title: null, body: 'Tạm được, hơi nguội.', status: 'published', version: 1 }]) },
    });
    expect(await screen.findByText('Tạm được, hơi nguội.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Viết đánh giá cho / })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Sửa đánh giá / }));
    expect(screen.getByLabelText('Nội dung').value).toBe('Tạm được, hơi nguội.');
    expect(calls.filter((c) => c.startsWith('/api/me/reviews'))).toHaveLength(1);
  });
});
