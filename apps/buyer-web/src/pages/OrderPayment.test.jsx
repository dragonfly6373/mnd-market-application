import { createQueryClient, createStorefrontApiClient, useSessionStore } from '@mnd-market/shared-logic';
import { createStorefrontMockFetch, vietQrPayload } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// The payment screen (E02-T07, ADR-007): the built order read, then the provisional R13 instructions.
const json = (data, status = 200) => new Response(JSON.stringify({ data, meta: null, errors: status < 400 ? [] : [{ code: 'NOT_FOUND', message: 'x' }] }), { status, headers: { 'Content-Type': 'application/json' } });
const PAYLOAD = vietQrPayload({ bankBin: '970000', accountNumber: '000123456789', amount: 90000, reference: '1041' });
const ORDER = { id: 'ord_1', displayId: '1041', currencyCode: 'VND', totals: { currencyCode: 'VND', total: 90000 }, payment: { providerId: 'vietqr_direct', state: 'pending_collection' }, buyerStatus: 'awaiting_payment_confirmation', fulfillment: { mode: 'DELIVERY', state: 'not_fulfilled' } };
const INSTRUCTIONS = { orderId: 'ord_1', displayId: '1041', providerId: 'vietqr_direct', qrPayload: PAYLOAD, amount: { amount: 90000, currencyCode: 'VND' }, reference: '1041', payee: { bankBin: '970000', bankName: 'Ngân hàng Thử nghiệm', accountNumber: '000123456789', accountName: 'NGUYEN VAN MAU' }, state: 'pending_collection' };

function renderAt(path, { order = ORDER, instructions = [INSTRUCTIONS] } = {}) {
  const calls = [];
  const mock = createStorefrontMockFetch();
  const answers = [...instructions];
  const fetchImpl = vi.fn(async (url, init) => {
    const { pathname } = new URL(String(url), 'http://x');
    calls.push(pathname);
    if (order && pathname === `/api/me/orders/${order.id}`) return typeof order.status === 'number' ? json(null, order.status) : json(order);
    if (pathname.endsWith('/payment-instructions') && order?.id && pathname.includes(order.id)) {
      const next = answers.length > 1 ? answers.shift() : answers[0];
      return typeof next === 'number' ? json(null, next) : json(next);
    }
    return mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />);
  return { ...view, router, calls };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useSessionStore.getState().signIn('id-token-1');
});

afterEach(() => vi.restoreAllMocks());

describe('buyer-web payment screen (ADR-007)', () => {
  it('shows the VietQR instructions for an order awaiting payment, and keeps the payee out of storage', async () => {
    const user = userEvent.setup();
    const { calls, container } = renderAt('/orders/ord_1/payment');
    expect(await screen.findByRole('img', { name: /^Mã VietQR chuyển khoản 90\.000/ })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Thanh toán đơn hàng' })).toBeTruthy();
    expect(screen.getByText('Đơn hàng #1041')).toBeTruthy();
    expect(screen.getByText('000123456789')).toBeTruthy();
    expect(calls.filter((p) => p.startsWith('/api/me/orders') || p.includes('payment-instructions'))).toEqual(['/api/me/orders/ord_1', '/api/orders/ord_1/payment-instructions']);
    expect(await axeViolations(container)).toEqual([]);

    // jsdom has no canvas: saving fails, and the buyer is told how else to keep the code.
    await user.click(screen.getByRole('button', { name: 'Lưu ảnh mã QR' }));
    expect(await screen.findByText('Không lưu được ảnh. Bạn có thể chụp màn hình mã QR.')).toBeTruthy();
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/000123456789|NGUYEN VAN MAU|000201/);
  });

  it('gives cash instructions without asking for VietQR instructions', async () => {
    const { calls } = renderAt('/orders/ord_1/payment', { order: { ...ORDER, payment: { providerId: 'cod', state: 'pending_collection' }, fulfillment: { mode: 'PICKUP' } } });
    expect(await screen.findByText('Bạn đến gian hàng lấy món và thanh toán tại đó.')).toBeTruthy();
    expect(calls.some((p) => p.includes('payment-instructions'))).toBe(false);
  });

  it('asks a signed-out buyer to sign in and requests nothing, and does the same on a 403', async () => {
    useSessionStore.getState().signOut();
    const first = renderAt('/orders/ord_1/payment');
    const page = await screen.findByRole('region', { name: 'Thanh toán đơn hàng' });
    const link = within(page).getByRole('link', { name: 'Đăng nhập' });
    expect(link.getAttribute('href')).toBe('/sign-in?returnTo=%2Forders%2Ford_1%2Fpayment');
    expect(first.calls.some((p) => p.includes('/orders/'))).toBe(false);
    first.unmount();

    useSessionStore.getState().signIn('id-token-1');
    renderAt('/orders/ord_1/payment', { order: { id: 'ord_1', status: 403 } });
    expect(await screen.findByText('Đăng nhập để xem đơn hàng')).toBeTruthy();
  });

  it('says when the order is not found', async () => {
    renderAt('/orders/ord_1/payment', { order: { id: 'ord_1', status: 404 } });
    expect(await screen.findByText('Không tìm thấy đơn hàng')).toBeTruthy();
  });

  it('draws no code while the instructions are missing or malformed, and checks again on request', async () => {
    const user = userEvent.setup();
    const { unmount } = renderAt('/orders/ord_1/payment', { instructions: [{ ...INSTRUCTIONS, amount: { amount: 4.5, currencyCode: 'VND' } }] });
    expect(await screen.findByText('Chưa có thông tin chuyển khoản')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    unmount();

    renderAt('/orders/ord_1/payment', { instructions: [404, INSTRUCTIONS] });
    expect(await screen.findByText('Chưa có thông tin chuyển khoản')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Kiểm tra lại' }));
    expect(await screen.findByRole('img', { name: /^Mã VietQR/ })).toBeTruthy();
  });

  it('says the stall confirmed when the instructions report it after the order read (backend ADR-060 D7)', async () => {
    renderAt('/orders/ord_1/payment', { instructions: [{ ...INSTRUCTIONS, qrPayload: null, payee: null, reference: null, state: 'captured' }] });
    expect(await screen.findByText('Gian hàng đã xác nhận nhận tiền')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByText('Chưa có thông tin chuyển khoản')).toBeNull();
  });

  it('shows a confirmed or cancelled order without its code (mock orders)', async () => {
    const paid = renderAt('/orders/order_mock_paid/payment', { order: null });
    expect(await screen.findByText('Gian hàng đã xác nhận nhận tiền')).toBeTruthy();
    expect(paid.calls.some((p) => p.includes('payment-instructions'))).toBe(false);
    paid.unmount();
    renderAt('/orders/order_mock_canceled/payment', { order: null });
    expect(await screen.findByText('Đơn hàng đã huỷ')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });
});
