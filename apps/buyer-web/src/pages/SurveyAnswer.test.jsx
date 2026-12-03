import { createQueryClient, createStorefrontApiClient, useSessionStore, usePromotionStore } from '@mnd-market/shared-logic';
import { createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// The answering form (E04-T03, ADR-016 D4–D7, D9, D12) against the survey mock (the built E16-T13 shapes).
function renderAt(path, { overrides = {} } = {}) {
  const mock = createStorefrontMockFetch();
  const fetchImpl = vi.fn(async (url, init) => {
    const path = new URL(String(url), 'http://x').pathname;
    const hit = Object.entries(overrides).find(([suffix]) => path.endsWith(suffix));
    return hit ? hit[1](url, init) : mock(url, init);
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />);
  const requests = () => fetchImpl.mock.calls.map(([url, init]) => ({ path: new URL(String(url), 'http://x').pathname, init }));
  return { ...view, router, requests };
}
const json = (data, status = 200) => new Response(JSON.stringify({ data, meta: null, errors: status >= 400 ? [{ code: 'X', message: 'x' }] : [] }), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  localStorage.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useSessionStore.getState().signIn('id-token-1');
});
afterEach(() => vi.restoreAllMocks());

const NPS = 'Bạn có sẵn lòng giới thiệu quán này không?';
const score = (view, group, n) => within(view.getByRole('radiogroup', { name: group })).getByRole('radio', { name: String(n) });
const form = () => screen.findByRole('form', { name: 'Khảo sát sau giao hàng' });

describe('survey answering page', () => {
  it('signed out: asks to sign in, coming back to the same survey and invitation', async () => {
    useSessionStore.setState(useSessionStore.getInitialState(), true);
    const { requests } = renderAt('/surveys/sv_mock_csat?invitation=inv_mock_1');
    const link = within(await screen.findByRole('region', { name: 'Khảo sát' })).getByRole('link', { name: 'Đăng nhập' });
    expect(decodeURIComponent(link.getAttribute('href'))).toMatch(/\/sign-in\?returnTo=\/surveys\/sv_mock_csat\?invitation=inv_mock_1$/);
    expect(requests().some((r) => r.path.includes('/feedback/surveys/'))).toBe(false);
  });

  it('walks the pages: a required question blocks, a condition shows and hides questions, and the receipt is shown once', async () => {
    const user = userEvent.setup();
    const { container, requests } = renderAt('/surveys/sv_mock_csat?invitation=inv_mock_1');
    const view = within(await form());
    expect(view.getByText('Bước 1/3')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);

    await user.click(view.getByRole('button', { name: 'Tiếp' }));
    expect(view.getByRole('alert').textContent).toBe('Vui lòng trả lời câu hỏi này.');

    // A low score shows the follow-up question; a high score shows the comment instead.
    await user.click(score(view, NPS, 4));
    await user.click(view.getByRole('button', { name: 'Tiếp' }));
    expect(view.getByText('Điều gì khiến bạn chưa hài lòng?')).toBeTruthy();
    await user.click(view.getByRole('button', { name: 'Quay lại' }));
    await user.click(score(view, NPS, 10));
    await user.click(view.getByRole('button', { name: 'Tiếp' }));
    expect(view.queryByText('Điều gì khiến bạn chưa hài lòng?')).toBeNull();
    await user.click(view.getByRole('checkbox', { name: 'Hương vị' }));
    await user.click(view.getByRole('button', { name: 'Tiếp' }));
    await user.type(view.getByRole('textbox', { name: 'Bạn muốn nhắn gì cho quán?' }), 'Ngon lắm');
    expect(view.getByText('8/300 ký tự')).toBeTruthy();
    await user.click(view.getByRole('button', { name: 'Tiếp' }));

    // The notice comes with the profile fields, which are optional.
    expect(view.getByText('Câu trả lời giúp gian hàng cải thiện món ăn.')).toBeTruthy();
    await user.click(view.getByRole('checkbox', { name: 'Tôi muốn quán liên hệ lại với tôi.' }));
    await user.click(view.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByText('Cảm ơn bạn đã trả lời khảo sát')).toBeTruthy();
    expect(screen.getByLabelText('Mã biên nhận').textContent).toBe('RC-MOCK-0001');
    const post = requests().find((r) => r.init?.method === 'POST' && r.path.endsWith('/responses'));
    const body = JSON.parse(post.init.body);
    expect(body).toMatchObject({ surveyVersion: 3, noticeHash: 'nh_mock_1', invitationId: 'inv_mock_1', contactRequested: true });
    expect(body.answers).toEqual([
      { questionKey: 'nps', value: 10 },
      { questionKey: 'liked', choices: ['taste'] },
      { questionKey: 'comment', text: 'Ngon lắm' },
    ]);
    expect(new Headers(post.init.headers).get('Idempotency-Key')).toBeTruthy();
    // The code is never stored.
    expect(JSON.stringify({ ...localStorage })).not.toContain('RC-MOCK');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('RC-MOCK');
  });

  it('drops the stored answer of a question a changed condition hides', async () => {
    const user = userEvent.setup();
    const { requests } = renderAt('/surveys/sv_mock_csat?invitation=inv_mock_1');
    const view = within(await form());
    await user.click(score(view, NPS, 3));
    await user.click(view.getByRole('button', { name: 'Tiếp' }));
    await user.click(view.getByRole('radio', { name: 'Giao chậm' }));
    await user.click(view.getByRole('button', { name: 'Quay lại' }));
    await user.click(score(view, NPS, 8));
    await user.click(view.getByRole('button', { name: 'Tiếp' }));
    await user.click(view.getByRole('button', { name: 'Tiếp' }));
    await user.click(view.getByRole('button', { name: 'Gửi' }));
    await screen.findByText('Cảm ơn bạn đã trả lời khảo sát');
    const post = requests().find((r) => r.init?.method === 'POST' && r.path.endsWith('/responses'));
    expect(JSON.parse(post.init.body).answers).toEqual([{ questionKey: 'nps', value: 8 }]);
  });

  it('a one-page confidential survey says the code is the only way back', async () => {
    const user = userEvent.setup();
    renderAt('/surveys/sv_mock_short');
    const view = within(await screen.findByRole('form', { name: 'Góp ý nhanh' }));
    expect(view.queryByRole('checkbox', { name: /liên hệ lại/ })).toBeNull();
    await user.click(view.getByRole('radio', { name: '5' }));
    await user.click(view.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText(/cách duy nhất để xem hoặc rút lại/)).toBeTruthy();
  });

  it('a closed survey shows "Khảo sát đã kết thúc" and no form', async () => {
    renderAt('/surveys/sv_mock_closed');
    expect(await screen.findByText('Khảo sát đã kết thúc')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Gửi' })).toBeNull();
  });

  it('an unknown survey says it was not found', async () => {
    renderAt('/surveys/sv_nope');
    await waitFor(() => expect(screen.getByRole('alert') ?? screen.getByRole('status')).toBeTruthy());
  });

  it('reloads and keeps the answers when the survey changed (409), saying so', async () => {
    const user = userEvent.setup();
    let calls = 0;
    renderAt('/surveys/sv_mock_short', {
      overrides: { '/responses': (url, init) => (++calls === 1 ? json(null, 409) : createStorefrontMockFetch()(url, init)) },
    });
    const view = within(await screen.findByRole('form', { name: 'Góp ý nhanh' }));
    await user.click(view.getByRole('radio', { name: '4' }));
    await user.click(view.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText(/Khảo sát vừa được cập nhật/)).toBeTruthy();
    expect(screen.getByRole('radio', { name: '4' }).checked).toBe(true);
  });

  it('keeps the form and says so when the buyer is offline-style refused with 422', async () => {
    const user = userEvent.setup();
    renderAt('/surveys/sv_mock_short', { overrides: { '/responses': () => json(null, 422) } });
    const view = within(await screen.findByRole('form', { name: 'Góp ý nhanh' }));
    await user.click(view.getByRole('radio', { name: '4' }));
    await user.click(view.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText(/Khảo sát đã kết thúc/)).toBeTruthy();
  });

  it('marks the question the backend names in a 400 (E16-T25 `field`) and keeps the form', async () => {
    const user = userEvent.setup();
    const refusal = () => new Response(JSON.stringify({ data: null, meta: null, errors: [{ code: 'VALIDATION_ERROR', message: 'answers.rating: invalid', field: 'answers.rating', reason: 'invalid' }] }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    renderAt('/surveys/sv_mock_short', { overrides: { '/responses': refusal } });
    const view = within(await screen.findByRole('form', { name: 'Góp ý nhanh' }));
    await user.click(view.getByRole('radio', { name: '4' }));
    await user.click(view.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Câu trả lời chưa hợp lệ.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gửi' })).toBeTruthy();
  });

  it('the "Trả lời" link of the pending list lands on the form', async () => {
    const user = userEvent.setup();
    const { router } = renderAt('/surveys');
    const list = await screen.findByRole('list', { name: 'Khảo sát' });
    await user.click(within(list).getAllByRole('link', { name: 'Trả lời' })[0]);
    expect(await form()).toBeTruthy();
    expect(router.state.location.search).toBe('?invitation=inv_mock_1');
  });

  it('after a submission the pending list is read again and no longer holds the answered invitation (E04-T03 host e2e)', async () => {
    const user = userEvent.setup();
    const { requests } = renderAt('/surveys');
    const list = await screen.findByRole('list', { name: 'Khảo sát' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    await user.click(within(list).getAllByRole('link', { name: 'Trả lời' })[1]);
    const short = within(await screen.findByRole('form', { name: 'Góp ý nhanh' }));
    await user.click(short.getByRole('radio', { name: '5' }));
    await user.click(short.getByRole('button', { name: 'Gửi' }));
    await user.click(await screen.findByRole('link', { name: 'Về danh sách khảo sát' }));
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Khảo sát' })).getAllByRole('listitem')).toHaveLength(1));
    expect(requests().filter((r) => r.path.endsWith('/surveys/pending')).length).toBeGreaterThanOrEqual(2);
  });

  it('the long survey with an invitation also leaves the pending list (host e2e a)', async () => {
    const user = userEvent.setup();
    renderAt('/surveys');
    const list = await screen.findByRole('list', { name: 'Khảo sát' });
    await user.click(within(list).getAllByRole('link', { name: 'Trả lời' })[0]);
    const view = within(await form());
    await user.click(score(view, NPS, 10));
    await user.click(view.getByRole('button', { name: 'Tiếp' }));
    await user.click(view.getByRole('checkbox', { name: 'Hương vị' }));
    await user.click(view.getByRole('button', { name: 'Tiếp' }));
    await user.type(view.getByRole('textbox', { name: 'Bạn muốn nhắn gì cho quán?' }), 'Ngon lắm');
    await user.click(view.getByRole('button', { name: 'Tiếp' }));
    await user.click(view.getByRole('button', { name: 'Gửi' }));
    await user.click(await screen.findByRole('link', { name: 'Về danh sách khảo sát' }));
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Khảo sát' })).getAllByRole('listitem')).toHaveLength(1));
  });

  it('a delivered order shows the card "Khảo sát về đơn này" and it opens the form', async () => {
    const user = userEvent.setup();
    renderAt('/orders/order_mock_past_1');
    const card = await screen.findByRole('region', { name: 'Khảo sát về đơn này' });
    await user.click(within(card).getByRole('link', { name: 'Trả lời' }));
    expect(await form()).toBeTruthy();
  });

  it('an order without a pending survey has no card', async () => {
    renderAt('/orders/order_mock_paid');
    await screen.findByRole('heading', { level: 1, name: 'Đơn hàng #1001' });
    expect(screen.queryByRole('region', { name: 'Khảo sát về đơn này' })).toBeNull();
  });

  // Survey reward code (E04-T06, ADR-020, backend E16-T20): the notice line before answering, the code on the receipt
  // with a pending state and one re-read of the answered list, and no reward line for a survey that names none.
  describe('survey reward', () => {
    const REWARD_FORM = 'Khảo sát có quà';
    const REWARD_LINE = /mã thưởng dùng một lần.*không bao giờ phụ thuộc vào câu trả lời/;

    it('shows the reward line of the notice before the first answer, once, and the receipt then holds a pending state', async () => {
      const user = userEvent.setup();
      const { requests } = renderAt('/surveys/sv_mock_reward');
      const view = within(await screen.findByRole('form', { name: REWARD_FORM }));
      expect(view.getAllByText(REWARD_LINE)).toHaveLength(1);
      expect(view.getByRole('note').textContent).toMatch(REWARD_LINE);
      await user.click(view.getByRole('radio', { name: '5' }));
      await user.click(view.getByRole('button', { name: 'Gửi' }));

      const reward = await screen.findByRole('group', { name: 'Mã thưởng' });
      expect(within(reward).getByText(/đang được cấp/)).toBeTruthy();
      expect(screen.queryByText('THUONG-MOCK-0001')).toBeNull();
      const answeredReads = () => requests().filter((r) => r.path.endsWith('/me/feedback/surveys/answered')).length;
      const before = answeredReads();
      await user.click(within(reward).getByRole('button', { name: 'Kiểm tra lại mã thưởng' }));
      expect(await screen.findByText('THUONG-MOCK-0001')).toBeTruthy();
      expect(answeredReads()).toBe(before + 1);
      await user.click(screen.getByRole('button', { name: 'Sao chép mã thưởng' }));
      expect(await screen.findByRole('button', { name: 'Sao chép mã thưởng' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Sao chép mã thưởng' }).textContent).toBe('Đã sao chép');
      // ADR-021 D6: the shortcut hands the code to the checkout field through memory only.
      await user.click(screen.getByRole('button', { name: 'Dùng mã thưởng khi đặt hàng' }));
      expect(await screen.findByText(/Mã đã được điền sẵn/)).toBeTruthy();
      expect(usePromotionStore.getState().prefill).toBe('THUONG-MOCK-0001');
      expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('THUONG-MOCK-0001');
      usePromotionStore.getState().reset();
    });

    it('a re-read that fails keeps the pending state and says so', async () => {
      const user = userEvent.setup();
      let fail = false;
      renderAt('/surveys/sv_mock_reward', { overrides: { '/me/feedback/surveys/answered': (url, init) => (fail ? json(null, 500) : createStorefrontMockFetch()(url, init)) } });
      const view = within(await screen.findByRole('form', { name: REWARD_FORM }));
      await user.click(view.getByRole('radio', { name: '5' }));
      await user.click(view.getByRole('button', { name: 'Gửi' }));
      const reward = await screen.findByRole('group', { name: 'Mã thưởng' });
      fail = true;
      await user.click(within(reward).getByRole('button', { name: 'Kiểm tra lại mã thưởng' }));
      expect(await within(reward).findByText(/chưa sẵn sàng/)).toBeTruthy();
      expect(within(reward).getByText(/đang được cấp/)).toBeTruthy();
    });

    it('a survey that names no reward shows no reward line and no reward on the receipt', async () => {
      const user = userEvent.setup();
      renderAt('/surveys/sv_mock_short');
      const view = within(await screen.findByRole('form', { name: 'Góp ý nhanh' }));
      expect(view.queryByRole('note')).toBeNull();
      await user.click(view.getByRole('radio', { name: '5' }));
      await user.click(view.getByRole('button', { name: 'Gửi' }));
      await screen.findByText('Cảm ơn bạn đã trả lời khảo sát');
      expect(screen.queryByRole('group', { name: /Mã thưởng/ })).toBeNull();
    });
  });
});
