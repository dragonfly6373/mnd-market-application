import { FeedbackProblem } from '@mnd-market/shared-logic';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { SellerRating } from './SellerRating.jsx';

function flowOf(overrides = {}) {
  return {
    completed: true,
    rating: null,
    isLoading: false,
    loadFailed: false,
    reload: vi.fn(),
    busy: false,
    problem: null,
    clearProblem: vi.fn(),
    submit: vi.fn(async () => true),
    edit: vi.fn(async () => true),
    withdraw: vi.fn(async () => true),
    ...overrides,
  };
}
const RATED = { id: 'sr_1', overall: 4, deliverySpeed: 5, packaging: null, status: 'published', version: 1 };

describe('SellerRating', () => {
  it('renders nothing for an order that is not completed', () => {
    expect(render(<SellerRating flow={flowOf({ completed: false })} />).container.firstChild).toBeNull();
  });

  it('asks for the overall score, offers the optional scores, and sends only what was chosen', async () => {
    const user = userEvent.setup();
    const flow = flowOf();
    const { container } = render(<SellerRating flow={flow} delivery />);
    expect(screen.getByRole('heading', { level: 2, name: 'Đánh giá quán' })).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Gửi đánh giá' }));
    expect(screen.getByRole('alert').textContent).toBe('Vui lòng chọn số sao.');
    expect(flow.submit).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole('radio', { name: '4 sao' })[0]);
    await user.click(screen.getAllByRole('radio', { name: '5 sao' })[2]);
    await user.click(screen.getByRole('button', { name: 'Gửi đánh giá' }));
    expect(flow.submit).toHaveBeenCalledWith({ overall: 4, deliverySpeed: null, packaging: 5 });
  });

  it('offers the delivery-speed score only for a delivery', () => {
    const { rerender } = render(<SellerRating flow={flowOf()} delivery={false} />);
    expect(screen.queryByText('Tốc độ giao hàng')).toBeNull();
    rerender(<SellerRating flow={flowOf()} delivery />);
    expect(screen.getByText('Tốc độ giao hàng')).toBeTruthy();
  });

  it('shows the stored scores and edits them with the stored rating, then leaves the form', async () => {
    const user = userEvent.setup();
    const flow = flowOf({ rating: RATED });
    const { container } = render(<SellerRating flow={flow} delivery />);
    expect(screen.getByText('4 trên 5')).toBeTruthy();
    expect(screen.getByText('5 trên 5')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Sửa' }));
    await user.click(screen.getAllByRole('radio', { name: '2 sao' })[0]);
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(flow.edit).toHaveBeenCalledWith({ current: RATED, scores: { overall: 2, deliverySpeed: 5, packaging: null } });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Lưu thay đổi' })).toBeNull());
  });

  it('keeps the form open and says why when a write is refused', async () => {
    const user = userEvent.setup();
    const flow = flowOf({ rating: RATED, problem: FeedbackProblem.CHANGED, edit: vi.fn(async () => false) });
    render(<SellerRating flow={flow} />);
    await user.click(screen.getByRole('button', { name: 'Sửa' }));
    await user.click(screen.getAllByRole('radio', { name: '1 sao' })[0]);
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('Nội dung đã thay đổi. Vui lòng tải lại và thử lại.');
  });

  it('withdraws only after the confirmation, with the safe action first', async () => {
    const user = userEvent.setup();
    const flow = flowOf({ rating: RATED });
    render(<SellerRating flow={flow} />);
    await user.click(screen.getByRole('button', { name: 'Xóa đánh giá' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Giữ lại' }));
    expect(flow.withdraw).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Xóa đánh giá' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Xóa đánh giá quán?' })).getByRole('button', { name: 'Xóa đánh giá' }));
    expect(flow.withdraw).toHaveBeenCalledWith('sr_1');
  });

  it('shows a hidden rating read-only', () => {
    render(<SellerRating flow={flowOf({ rating: { ...RATED, status: 'hidden' } })} />);
    expect(screen.getByText('Đánh giá của bạn đang được xem xét nên chưa sửa được.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sửa' })).toBeNull();
  });

  it('shows loading and a failed load with a retry', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SellerRating flow={flowOf({ isLoading: true })} />);
    expect(screen.getByText('Đang tải đánh giá…')).toBeTruthy();
    const flow = flowOf({ loadFailed: true });
    rerender(<SellerRating flow={flow} />);
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(flow.reload).toHaveBeenCalled();
  });

  it('blocks sending while offline', () => {
    const spy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<SellerRating flow={flowOf()} />);
    expect(screen.getByRole('button', { name: 'Gửi đánh giá' }).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Bạn đang ngoại tuyến.');
    spy.mockRestore();
  });
});
