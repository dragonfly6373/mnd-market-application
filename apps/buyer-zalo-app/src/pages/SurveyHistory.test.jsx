import { createQueryClient, createStorefrontApiClient, useSessionStore } from '@mnd-market/shared-logic';
import { createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// The answered history, the shared results and "my answers" (E04-T04, ADR-016 D10, D11) against the survey mock;
// the by-account read is backend E16-T27 (R28, built).
let mock;
function renderAt(path) {
  const fetchImpl = vi.fn((url, init) => mock(url, init));
  const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42' + path], basename: '/zapps/42' });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />);
  return { ...view, router, fetchImpl };
}

/** Answers a survey straight through the mock, as an earlier session would have. */
async function answer(surveyId, body) {
  const api = createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: mock });
  const { data } = await api.post(`/feedback/surveys/${surveyId}/responses`, body);
  return data;
}
const CSAT = { surveyVersion: 3, noticeHash: 'nh_mock_1', answers: [{ questionKey: 'nps', value: 9 }, { questionKey: 'liked', choices: ['taste', 'price'] }, { questionKey: 'comment', text: 'Ngon' }] };
const SHORT = { surveyVersion: 1, noticeHash: 'nh_mock_2', answers: [{ questionKey: 'rating', value: 5 }] };

beforeEach(() => {
  localStorage.clear();
  mock = createStorefrontMockFetch();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useSessionStore.getState().signIn('id-token-1');
});
afterEach(() => vi.restoreAllMocks());

describe('answered history', () => {
  it('is empty before any answer', async () => {
    renderAt('/surveys');
    expect(await screen.findByText('Bạn chưa trả lời khảo sát nào')).toBeTruthy();
  });

  it('lists answered surveys with the reply and a results link, and passes axe', async () => {
    await answer('sv_mock_csat', CSAT);
    const { container } = renderAt('/surveys');
    const list = await screen.findByRole('list', { name: 'Khảo sát đã trả lời' });
    expect(within(list).getByText('Khảo sát sau giao hàng')).toBeTruthy();
    expect(within(list).getByText('Đã trả lời ngày 23/11/2026')).toBeTruthy();
    expect(within(list).getByText(/Cảm ơn bạn đã góp ý!/)).toBeTruthy();
    expect(within(list).getByRole('link', { name: 'Xem kết quả' }).getAttribute('href')).toMatch(/\/surveys\/sv_mock_csat\/results$/);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows my answers by account for an identified survey, and withdraws them after confirming', async () => {
    const user = userEvent.setup();
    await answer('sv_mock_csat', CSAT);
    renderAt('/surveys');
    await user.click(await screen.findByRole('button', { name: 'Xem câu trả lời của tôi Khảo sát sau giao hàng' }));
    expect(await screen.findByText('Hương vị, Giá cả')).toBeTruthy();
    expect(screen.getByText('Bạn có sẵn lòng giới thiệu quán này không?')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Rút lại câu trả lời Khảo sát sau giao hàng' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Rút lại câu trả lời?' })).getByRole('button', { name: 'Rút lại' }));
    await waitFor(() => expect(screen.getByText('Bạn chưa trả lời khảo sát nào')).toBeTruthy());
  });

  it('a confidential answer says it is reachable only with the receipt code', async () => {
    const user = userEvent.setup();
    await answer('sv_mock_short', SHORT);
    renderAt('/surveys');
    await user.click(await screen.findByRole('button', { name: 'Xem câu trả lời của tôi Góp ý nhanh' }));
    expect((await screen.findByText('Câu trả lời ẩn danh chỉ xem được bằng mã biên nhận.')).getAttribute('role')).toBe('alert');
  });
});

describe('my answers by receipt code', () => {
  it('reads the answers once, clears the field, and withdraws after confirming', async () => {
    const user = userEvent.setup();
    const receipt = await answer('sv_mock_short', SHORT);
    const { fetchImpl } = renderAt('/surveys');
    const field = await screen.findByLabelText('Mã biên nhận');
    await user.type(field, receipt.receiptCode);
    await user.click(screen.getByRole('button', { name: 'Xem' }));
    expect(await screen.findByText('Bạn chấm mấy sao cho bữa sáng?')).toBeTruthy();
    const reads = fetchImpl.mock.calls.filter(([url]) => String(url).includes('/survey-responses/mine'));
    expect(reads).toHaveLength(1);
    expect(new Headers(reads[0][1].headers).get('X-Survey-Receipt')).toBe(receipt.receiptCode);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(receipt.receiptCode);
    await user.click(screen.getByRole('button', { name: 'Rút lại câu trả lời' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Rút lại câu trả lời?' })).getByRole('button', { name: 'Rút lại' }));
    expect(await screen.findByText('Đã rút lại câu trả lời của bạn.')).toBeTruthy();
    expect(screen.getByLabelText('Mã biên nhận').value).toBe('');
  });

  it('a wrong code says so and keeps the field empty', async () => {
    const user = userEvent.setup();
    renderAt('/surveys');
    await user.type(await screen.findByLabelText('Mã biên nhận'), 'RC-WRONG');
    await user.click(screen.getByRole('button', { name: 'Xem' }));
    expect(await screen.findByText(/Không tìm thấy câu trả lời với mã này/)).toBeTruthy();
    expect(screen.getByLabelText('Mã biên nhận').value).toBe('');
  });
});

describe('shared results page', () => {
  it('shows aggregates with the question labels, the featured answers, and a suppressed question', async () => {
    await answer('sv_mock_csat', CSAT);
    const { container } = renderAt('/surveys/sv_mock_csat/results');
    expect(await screen.findByText('12 người đã trả lời')).toBeTruthy();
    expect(screen.getByText('Bạn có sẵn lòng giới thiệu quán này không?')).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('83%')).toBeTruthy();
    expect(screen.getByText('Cơm nóng, giao nhanh.')).toBeTruthy();
    expect(screen.getByText('Chưa đủ câu trả lời để hiển thị')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('a suppressed result shows the not-enough-answers line', async () => {
    await answer('sv_mock_short', SHORT);
    renderAt('/surveys/sv_mock_short/results');
    expect(await screen.findByText('Chưa đủ câu trả lời để hiển thị')).toBeTruthy();
  });

  it('no results before answering: "Chưa có kết quả để xem"; signed out: asks to sign in', async () => {
    const first = renderAt('/surveys/sv_mock_csat/results');
    expect(await screen.findByText('Chưa có kết quả để xem')).toBeTruthy();
    first.unmount();
    useSessionStore.setState(useSessionStore.getInitialState(), true);
    renderAt('/surveys/sv_mock_csat/results');
    expect(await screen.findByText('Đăng nhập để xem kết quả')).toBeTruthy();
  });

  // Survey reward code (E04-T06, ADR-020): the answered list carries `reward {code}`; `code` null is pending.
  describe('survey reward', () => {
    const REWARD = { surveyVersion: 1, noticeHash: 'nh_mock_reward', answers: [{ questionKey: 'rating', value: 5 }] };

    it('shows the code of an answered survey with a copy button, and nothing for a survey without a reward', async () => {
      const user = userEvent.setup();
      await answer('sv_mock_reward', REWARD);
      await answer('sv_mock_short', SHORT);
      renderAt('/surveys');
      const list = await screen.findByRole('list', { name: 'Khảo sát đã trả lời' });
      expect(within(list).getAllByRole('listitem')).toHaveLength(2);
      expect(within(list).getAllByRole('group', { name: /Mã thưởng/ })).toHaveLength(1);
      expect(within(list).getByText('THUONG-MOCK-0001')).toBeTruthy();
      await user.click(within(list).getByRole('button', { name: 'Sao chép mã thưởng Khảo sát có quà' }));
      expect(within(list).getByRole('button', { name: 'Sao chép mã thưởng Khảo sát có quà' }).textContent).toBe('Đã sao chép');
    });

    it('a pending reward shows the pending line, and "Kiểm tra lại" re-reads the list once', async () => {
      const user = userEvent.setup();
      await answer('sv_mock_reward', REWARD);
      const real = mock;
      let pending = true;
      mock = async (url, init) => {
        const response = await real(url, init);
        if (!pending || !String(url).includes('/me/feedback/surveys/answered')) return response;
        const body = await response.json();
        body.data.data = body.data.data.map((row) => ({ ...row, reward: { code: null } }));
        return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
      };
      const { fetchImpl } = renderAt('/surveys');
      const group = await screen.findByRole('group', { name: 'Mã thưởng Khảo sát có quà' });
      expect(within(group).getByText(/đang được cấp/)).toBeTruthy();
      const reads = () => fetchImpl.mock.calls.filter(([url]) => String(url).includes('/me/feedback/surveys/answered')).length;
      expect(reads()).toBe(1);
      pending = false;
      await user.click(within(group).getByRole('button', { name: 'Kiểm tra lại mã thưởng Khảo sát có quà' }));
      expect(await screen.findByText('THUONG-MOCK-0001')).toBeTruthy();
      expect(reads()).toBe(2);
    });
  });
});
