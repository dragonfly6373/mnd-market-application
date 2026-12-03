import { createQueryClient, createStorefrontApiClient, useSessionStore } from '@mnd-market/shared-logic';
import { MOCK_CHAT_PURGED_ORDER, MOCK_SELLER_REPLY, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Chat on the order detail (E08-T04; ADR-025 D6; user decision 2026-12-03 (decision 24), M2-M5) against the chat mock that follows the built R39 contract
// (backend ADR-084; E08-T06).
const json = (data, status = 200) => new Response(JSON.stringify({ data, meta: null, errors: status < 400 ? [] : [{ code: 'X', message: 'x' }] }), { status, headers: { 'Content-Type': 'application/json' } });

const zalo = { getAccessToken: async () => 'zat_lan', getPhoneToken: async () => 'pht_900000123', saveImage: async () => {}, openChat: vi.fn(async () => {}) };

function renderAt(path, { overrides = {}, pageLimit } = {}) {
  const calls = [];
  const urls = [];
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(async (url, init) => {
    const parsed = new URL(String(url), 'http://x');
    urls.push(`${init?.method ?? 'GET'} ${parsed.pathname.replace(/^\/api/, '')}${parsed.search}`);
    calls.push(`${init?.method ?? 'GET'} ${parsed.pathname.replace(/^\/api/, '')}`);
    const override = overrides[`${init?.method ?? 'GET'} ${parsed.pathname}`];
    return override ? override(parsed, init) : mock(pageLimit ? String(url).replace('limit=100', `limit=${pageLimit}`) : url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo} />);
  return { ...view, router, calls, urls };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useSessionStore.getState().signIn('id-token-1');
});
afterEach(() => vi.restoreAllMocks());

describe('buyer-zalo-app order chat (E08-T04)', () => {
  it('shows the retention notice, lets only the buyer start, sends text, and reports the stall\'s reply', async () => {
    const user = userEvent.setup();
    const { container, calls } = renderAt('/orders/order_mock_paid');
    const chat = await screen.findByRole('region', { name: 'Trò chuyện với gian hàng' });
    expect(within(chat).getByText(/được lưu 90 ngày sau khi đơn hàng đóng/)).toBeTruthy();
    expect(await within(chat).findByText(/Gian hàng chỉ trả lời sau khi bạn gửi tin nhắn đầu tiên/)).toBeTruthy();
    expect(within(chat).queryByRole('textbox')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);

    await user.click(within(chat).getByRole('button', { name: 'Bắt đầu trò chuyện' }));
    const box = await within(chat).findByRole('textbox', { name: 'Tin nhắn' });
    expect(within(chat).getByRole('button', { name: 'Gửi' }).disabled).toBe(true);
    await user.type(box, 'Cho mình hỏi giờ giao');
    expect(within(chat).getByText('21/1000')).toBeTruthy();
    await user.click(within(chat).getByRole('button', { name: 'Gửi' }));
    const list = await within(chat).findByRole('list', { name: 'Tin nhắn' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
    expect(within(list).getByText('Cho mình hỏi giờ giao')).toBeTruthy();
    expect(within(list).getByText(MOCK_SELLER_REPLY)).toBeTruthy();
    expect(box.value).toBe('');
    expect(within(list).getAllByRole('button', { name: /^Báo cáo/ })).toHaveLength(1);

    await user.click(within(list).getByRole('button', { name: /^Báo cáo tin nhắn của gian hàng/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Báo cáo tin nhắn' });
    await user.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }));
    expect(within(dialog).getByRole('alert').textContent).toBe('Vui lòng chọn lý do.');
    await user.click(within(dialog).getByRole('radio', { name: 'Spam hoặc quảng cáo' }));
    await user.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(list).getByText('Đã báo cáo')).toBeTruthy();
    expect(calls.filter((c) => c.startsWith('POST')).some((c) => c.endsWith('/report'))).toBe(true);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('says an order past its purge window cannot be opened, and a too-fast send keeps the draft', async () => {
    const user = userEvent.setup();
    renderAt(`/orders/${MOCK_CHAT_PURGED_ORDER}`, { overrides: { [`GET /api/me/orders/${MOCK_CHAT_PURGED_ORDER}`]: () => json({ id: MOCK_CHAT_PURGED_ORDER, displayId: 1, status: 'delivered', items: [], currencyCode: 'VND' }) } });
    const chat = await screen.findByRole('region', { name: 'Trò chuyện với gian hàng' });
    await user.click(await within(chat).findByRole('button', { name: 'Bắt đầu trò chuyện' }));
    expect((await within(chat).findByRole('alert')).textContent).toBe('Không thể mở cuộc trò chuyện cho đơn hàng này vì đã quá thời gian lưu.');
  });

  it('keeps the draft and says so when sending is rate limited', async () => {
    const user = userEvent.setup();
    renderAt('/orders/order_mock_paid', { overrides: { 'POST /api/me/conversations/conv_mock_1/messages': () => new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'RATE_LIMITED', message: 'x', reason: 'rateLimited' }] }), { status: 429, headers: { 'Content-Type': 'application/json' } }) } });
    const chat = await screen.findByRole('region', { name: 'Trò chuyện với gian hàng' });
    await user.click(await within(chat).findByRole('button', { name: 'Bắt đầu trò chuyện' }));
    const box = await within(chat).findByRole('textbox', { name: 'Tin nhắn' });
    await user.type(box, 'Xin chào');
    await user.click(within(chat).getByRole('button', { name: 'Gửi' }));
    expect((await within(chat).findByRole('alert')).textContent).toBe('Bạn gửi hơi nhanh. Vui lòng đợi một chút rồi thử lại.');
    expect(box.value).toBe('Xin chào');
  });
  it('reads older messages on request through the cursor and keeps the reader in place (E08 history paging)', async () => {
    const user = userEvent.setup();
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const { urls } = renderAt('/orders/order_mock_paid', { pageLimit: 2 });
    const chat = await screen.findByRole('region', { name: 'Trò chuyện với gian hàng' });
    await user.click(await within(chat).findByRole('button', { name: 'Bắt đầu trò chuyện' }));
    const box = await within(chat).findByRole('textbox', { name: 'Tin nhắn' });
    expect(within(chat).queryByRole('button', { name: 'Xem tin nhắn cũ hơn' })).toBeNull();
    await user.type(box, 'Một');
    await user.click(within(chat).getByRole('button', { name: 'Gửi' }));
    await waitFor(() => expect(within(chat).getAllByRole('listitem')).toHaveLength(2));
    await user.clear(box);
    await user.type(box, 'Hai');
    await user.click(within(chat).getByRole('button', { name: 'Gửi' }));

    // The newest two are shown; the first message is on an older page.
    const older = await within(chat).findByRole('button', { name: 'Xem tin nhắn cũ hơn' });
    await waitFor(() => expect(within(chat).getAllByRole('listitem')).toHaveLength(2));
    expect(within(chat).queryByText('Một')).toBeNull();
    expect(urls.filter((u) => u.includes('/messages?')).every((u) => !u.includes('cursor='))).toBe(true);
    const first = within(chat).getAllByRole('listitem')[0];
    first.getBoundingClientRect = vi.fn().mockReturnValueOnce({ top: 100 }).mockReturnValue({ top: 160 });
    await user.click(older);
    await waitFor(() => expect(within(chat).getAllByRole('listitem')).toHaveLength(3));
    expect(within(chat).getAllByRole('listitem')[0].textContent).toContain('Một');
    expect(urls.some((u) => /\/messages\?.*cursor=o2/.test(u))).toBe(true);
    expect(within(chat).queryByRole('button', { name: 'Xem tin nhắn cũ hơn' })).toBeNull();
    // The page keeps the place: the message that was first moved down by 60, so the window scrolls by 60.
    expect(scroll).toHaveBeenCalledWith(0, 60);
  });

});
