import { FeedbackProblem } from '@mnd-market/shared-logic';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { LineReview } from './LineReview.jsx';

function flowOf(overrides = {}) {
  return { review: null, busy: false, problem: null, clearProblem: vi.fn(), submit: vi.fn(async () => true), edit: vi.fn(async () => true), withdraw: vi.fn(async () => true), ...overrides };
}
const REVIEW = { id: 'rv_1', orderItemId: 'l1', rating: 4, title: 'Ổn', body: 'Món ngon, giao đúng giờ.', status: 'published', version: 2 };
const BODY = 'Món ngon, giao đúng giờ.';

describe('LineReview', () => {
  it('offers "Viết đánh giá" named for the dish, and opens an accessible form', async () => {
    const user = userEvent.setup();
    const { container } = render(<LineReview flow={flowOf()} dish="Cơm gà" />);
    await user.click(screen.getByRole('button', { name: 'Viết đánh giá cho Cơm gà' }));
    expect(screen.getByRole('form', { name: 'Đánh giá Cơm gà' })).toBeTruthy();
    expect(screen.getByText('0/2000 ký tự (tối thiểu 10)')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('checks the stars and the body before sending, then sends the trimmed fields', async () => {
    const user = userEvent.setup();
    const flow = flowOf();
    render(<LineReview flow={flow} dish="Cơm gà" />);
    await user.click(screen.getByRole('button', { name: 'Viết đánh giá cho Cơm gà' }));
    await user.type(screen.getByLabelText('Nội dung'), '  ngắn  ');
    await user.click(screen.getByRole('button', { name: 'Gửi đánh giá' }));
    const alerts = screen.getAllByRole('alert').map((a) => a.textContent);
    expect(alerts).toEqual(['Vui lòng chọn số sao.', 'Nội dung cần ít nhất 10 ký tự.']);
    expect(flow.submit).not.toHaveBeenCalled();
    await user.click(screen.getByRole('radio', { name: '5 sao' }));
    await user.clear(screen.getByLabelText('Nội dung'));
    await user.type(screen.getByLabelText('Nội dung'), `  ${BODY}  `);
    await user.type(screen.getByLabelText(/Tiêu đề/), ' Ổn ');
    await user.click(screen.getByRole('button', { name: 'Gửi đánh giá' }));
    expect(flow.submit).toHaveBeenCalledWith({ rating: 5, title: 'Ổn', body: BODY });
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull());
  });

  it('shows the review with Sửa and Xóa; the edit starts from its text', async () => {
    const user = userEvent.setup();
    const flow = flowOf({ review: REVIEW });
    const { container } = render(<LineReview flow={flow} dish="Cơm gà" />);
    expect(screen.getByText(BODY)).toBeTruthy();
    expect(screen.getByText('Bạn đánh giá 4 trên 5')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Sửa đánh giá Cơm gà' }));
    expect(screen.getByLabelText('Nội dung').value).toBe(BODY);
    expect(screen.getByLabelText(/Tiêu đề/).value).toBe('Ổn');
    await user.click(screen.getByRole('radio', { name: '2 sao' }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(flow.edit).toHaveBeenCalledWith({ rating: 2, title: 'Ổn', body: BODY });
  });

  it('keeps the form and the text when a write is refused', async () => {
    const user = userEvent.setup();
    const flow = flowOf({ problem: FeedbackProblem.NOT_DELIVERED, submit: vi.fn(async () => false) });
    render(<LineReview flow={flow} dish="Cơm gà" />);
    await user.click(screen.getByRole('button', { name: 'Viết đánh giá cho Cơm gà' }));
    await user.click(screen.getByRole('radio', { name: '3 sao' }));
    await user.type(screen.getByLabelText('Nội dung'), BODY);
    await user.click(screen.getByRole('button', { name: 'Gửi đánh giá' }));
    expect(screen.getByLabelText('Nội dung').value).toBe(BODY);
    expect(screen.getByText('Chỉ món đã giao mới đánh giá được.')).toBeTruthy();
  });

  it('withdraws only after the confirmation', async () => {
    const user = userEvent.setup();
    const flow = flowOf({ review: REVIEW });
    render(<LineReview flow={flow} dish="Cơm gà" />);
    await user.click(screen.getByRole('button', { name: 'Xóa đánh giá Cơm gà' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Xóa đánh giá món?' })).getByRole('button', { name: 'Giữ lại' }));
    expect(flow.withdraw).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Xóa đánh giá Cơm gà' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Xóa đánh giá món?' })).getByRole('button', { name: 'Xóa đánh giá' }));
    expect(flow.withdraw).toHaveBeenCalled();
  });

  it('shows a hidden review read-only, without editing', () => {
    render(<LineReview flow={flowOf({ review: { ...REVIEW, status: 'hidden' } })} dish="Cơm gà" />);
    expect(screen.getByText('Đánh giá của bạn đang được xem xét nên chưa sửa được.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Sửa/ })).toBeNull();
  });

  it('wraps the buyer\'s own long text without markup injection', () => {
    const { container } = render(<LineReview flow={flowOf({ review: { ...REVIEW, body: '<img src=x onerror=alert(1)> ' + 'a'.repeat(300) } })} dish="Cơm gà" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.line-review__body').textContent).toContain('<img src=x');
  });
});
