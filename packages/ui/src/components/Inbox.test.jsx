import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { InboxList, PromotionsOptIn } from './Inbox.jsx';
import { axeViolations } from '../testing/a11y.js';

// ADR-025 D7 (user decision 2026-12-03 (decision 24), M6, M7).
const ITEMS = [
  { id: 'i1', title: 'Đơn hàng đã giao', body: 'Đơn hàng của bạn đã được giao.', path: '/orders/ord_1', createdAt: '2026-12-03T05:00:00Z', read: false },
  { id: 'i2', title: 'Khảo sát sắp hết hạn', body: 'Bạn có khảo sát sắp hết hạn.', path: null, createdAt: '2026-12-02T05:00:00Z', read: true },
];
const link = (item, content, className) => (
  <a href={item.path} className={className}>
    {content}
  </a>
);
const props = { items: ITEMS, unreadCount: 1, renderItemLink: link, onMarkRead: () => {}, onMarkAllRead: () => {}, onRetry: () => {} };

describe('InboxList', () => {
  it('lists messages, names the unread one in its link, and shows the unread count', async () => {
    const { container } = render(<InboxList {...props} />);
    const list = screen.getByRole('list', { name: 'Thông báo' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByRole('link', { name: /^Chưa đọc:\s*Đơn hàng đã giao/ }).getAttribute('href')).toBe('/orders/ord_1');
    expect(within(list).queryByRole('link', { name: /Khảo sát/ })).toBeNull();
    expect(screen.getByText('Bạn có 1 thông báo chưa đọc')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('marks one or all read, and hides the actions when everything is read', async () => {
    const user = userEvent.setup();
    const onMarkRead = vi.fn();
    const onMarkAllRead = vi.fn();
    const { rerender } = render(<InboxList {...props} onMarkRead={onMarkRead} onMarkAllRead={onMarkAllRead} />);
    await user.click(screen.getByRole('button', { name: 'Đánh dấu đã đọc: Đơn hàng đã giao' }));
    expect(onMarkRead).toHaveBeenCalledWith(ITEMS[0]);
    await user.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));
    expect(onMarkAllRead).toHaveBeenCalledTimes(1);
    rerender(<InboxList {...props} items={ITEMS.map((i) => ({ ...i, read: true }))} unreadCount={0} />);
    expect(screen.queryByRole('button', { name: /Đánh dấu/ })).toBeNull();
    expect(screen.getByText('Bạn đã đọc hết thông báo')).toBeTruthy();
  });

  it('loads more, and has empty, loading and error states', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    const { rerender } = render(<InboxList {...props} hasMore onLoadMore={onLoadMore} />);
    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    expect(onLoadMore).toHaveBeenCalled();
    rerender(<InboxList {...props} items={[]} unreadCount={0} />);
    expect(screen.getByText('Hộp thư trống')).toBeTruthy();
    rerender(<InboxList {...props} items={undefined} isLoading />);
    expect(screen.getByText('Đang tải hộp thư…')).toBeTruthy();
    rerender(<InboxList {...props} items={undefined} error={new Error('x')} />);
    expect(screen.getByRole('button', { name: /Thử lại/ })).toBeTruthy();
    rerender(<InboxList {...props} actionError={new Error('x')} />);
    expect(screen.getByRole('alert').textContent).toBe('Không cập nhật được thông báo. Vui lòng thử lại.');
  });
});

describe('PromotionsOptIn', () => {
  it('is a checkbox that reports the new choice, off by default, with the transactional note', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<PromotionsOptIn optedIn={false} onChange={onChange} />);
    const box = screen.getByRole('checkbox', { name: 'Nhận thông báo khuyến mãi' });
    expect(box.checked).toBe(false);
    await user.click(box);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getByText(/Mặc định tắt/)).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });
});
