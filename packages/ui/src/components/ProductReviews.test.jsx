import { FeedbackProblem } from '@mnd-market/shared-logic';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { ReviewsPanel } from './ProductReviews.jsx';

const REVIEW = { id: 'rv_1', rating: 4, title: 'Ngon', body: 'Món nóng, vừa miệng.', verifiedPurchase: true, publishedAt: '2026-11-23T05:30:00Z', edited: true, helpfulCount: 2, voted: false, storeReply: { body: 'Cảm ơn bạn!', repliedAt: null, edited: false } };

function panelOf(overrides = {}) {
  return {
    sort: 'newest', setSort: vi.fn(), summary: { count: 2, average: 4.5, counts: {} }, reviews: [REVIEW], isLoading: false, error: null, retry: vi.fn(),
    hasMore: false, isLoadingMore: false, loadMore: vi.fn(), problems: {}, reported: {}, busyId: null,
    toggleVote: vi.fn(async () => true), report: vi.fn(async () => ({ ok: true, problem: null })), ...overrides,
  };
}
const view = (panel, props = {}) => render(<ReviewsPanel panel={panel} dish="Cơm gà" signedIn {...props} />);

describe('ReviewsPanel', () => {
  it('shows the summary, the review with its badges and the store reply, and passes axe', async () => {
    const { container } = view(panelOf());
    expect(screen.getByText('4,5 trên 5, 2 đánh giá')).toBeTruthy();
    const item = within(screen.getByRole('list', { name: 'Đánh giá Cơm gà' })).getByRole('listitem');
    expect(item.textContent).toContain('Ngon');
    expect(item.textContent).toContain('Đã mua hàng');
    expect(item.textContent).toContain('Đã chỉnh sửa');
    expect(item.textContent).toContain('Phản hồi từ quán');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows the loading, empty and failed states; the failure offers a retry', async () => {
    const user = userEvent.setup();
    const { rerender } = view(panelOf({ isLoading: true, reviews: [] }));
    expect(screen.getByRole('status').textContent).toBe('Đang tải đánh giá…');
    const retry = vi.fn();
    rerender(<ReviewsPanel panel={panelOf({ error: new Error('x'), reviews: [], retry })} dish="Cơm gà" signedIn />);
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(retry).toHaveBeenCalled();
    rerender(<ReviewsPanel panel={panelOf({ reviews: [], summary: { count: 0, average: null, counts: {} } })} dish="Cơm gà" signedIn />);
    expect(screen.getByText('Chưa có đánh giá')).toBeTruthy();
  });

  it('changes the sort and loads more', async () => {
    const user = userEvent.setup();
    const panel = panelOf({ hasMore: true });
    view(panel);
    await user.selectOptions(screen.getByLabelText('Sắp xếp'), 'lowest');
    expect(panel.setSort).toHaveBeenCalledWith('lowest');
    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    expect(panel.loadMore).toHaveBeenCalled();
  });

  it('votes, and shows a refusal on the review it concerns', async () => {
    const user = userEvent.setup();
    const panel = panelOf({ problems: { rv_1: FeedbackProblem.OWN_REVIEW } });
    view(panel);
    await user.click(screen.getByRole('button', { name: 'Hữu ích (2)' }));
    expect(panel.toggleVote).toHaveBeenCalledWith(expect.objectContaining({ id: 'rv_1' }));
    expect(screen.getByRole('alert').textContent).toBe('Bạn không thể chọn hữu ích cho đánh giá của chính mình.');
  });

  it('signed out: no vote or report buttons, the count as text, and the sign-in hint', () => {
    view(panelOf(), { signedIn: false, signIn: <p>Đăng nhập để bình chọn</p> });
    expect(screen.queryByRole('button', { name: /Hữu ích|Báo cáo/ })).toBeNull();
    expect(screen.getByText('Hữu ích (2)')).toBeTruthy();
    expect(screen.getByText('Đăng nhập để bình chọn')).toBeTruthy();
  });

  it('reports with a reason and a trimmed-by-backend note; "already reported" closes the dialog and marks it', async () => {
    const user = userEvent.setup();
    const report = vi.fn(async () => ({ ok: false, problem: FeedbackProblem.ALREADY_DONE }));
    view(panelOf({ report }));
    await user.click(screen.getByRole('button', { name: 'Báo cáo' }));
    const dialog = screen.getByRole('dialog', { name: 'Báo cáo đánh giá' });
    expect(await axeViolations(dialog)).toEqual([]);
    await user.click(within(dialog).getByRole('radio', { name: 'Lý do khác' }));
    await user.type(within(dialog).getByLabelText(/Ghi chú/), 'quảng cáo');
    await user.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }));
    expect(report).toHaveBeenCalledWith('rv_1', { reasonCode: 'other', note: 'quảng cáo' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the dialog open with the refusal when the report fails, and Hủy closes it', async () => {
    const user = userEvent.setup();
    view(panelOf({ report: vi.fn(async () => ({ ok: false, problem: FeedbackProblem.OFFLINE })) }));
    await user.click(screen.getByRole('button', { name: 'Báo cáo' }));
    const dialog = screen.getByRole('dialog', { name: 'Báo cáo đánh giá' });
    await user.click(within(dialog).getByRole('radio', { name: 'Spam hoặc quảng cáo' }));
    await user.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
