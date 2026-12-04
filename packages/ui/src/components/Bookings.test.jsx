import { ApiRequestError, ErrorKind } from '@mnd-market/shared-logic';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { BookingList, BookingStatusPill } from './Bookings.jsx';

// E05-T05 (ADR-017 D8): bookings as shared-logic's toMyBooking() returns them.
const NOW = new Date('2026-11-23T05:30:00Z').getTime();
const row = (over) => ({ instanceId: 'b1', orderId: 'o1', slotId: 's1', resourceId: 'r1', startsAt: '2026-11-25T10:00:00Z', endsAt: '2026-11-25T11:00:00Z', quantity: 2, status: 'CONFIRMED', title: 'Sân cầu lông', storeId: 'st_1', ...over });
const ROWS = [
  row(),
  row({ instanceId: 'b2', orderId: null, title: null, startsAt: '2026-11-20T10:00:00Z', endsAt: '2026-11-20T11:00:00Z', status: 'COMPLETED' }),
  row({ instanceId: 'b3', startsAt: '2026-11-26T10:00:00Z', endsAt: '2026-11-26T11:00:00Z', status: 'CANCELED' }),
];
const link = (booking, content) => (
  <a href={`/orders/${booking.orderId}`} className="order-row">
    {content}
  </a>
);
const list = (props) => render(<BookingList bookings={ROWS} renderOrderLink={link} now={NOW} {...props} />);
const items = () => within(screen.getByRole('list', { name: 'Lịch đặt' })).getAllByRole('listitem');

describe('BookingList', () => {
  it('shows the upcoming bookings first: title, day, time in market time, places and status', async () => {
    const { container } = list();
    expect(items()).toHaveLength(1);
    // 10:00Z is 17:00 in Asia/Ho_Chi_Minh.
    expect(items()[0].textContent).toMatch(/^Sân cầu lông.*25\/11\/2026.*17:00–18:00 · 2 chỗĐã xác nhận/);
    expect(within(items()[0]).getByRole('link').getAttribute('href')).toBe('/orders/o1');
    expect(screen.getByRole('button', { name: 'Sắp tới' }).getAttribute('aria-pressed')).toBe('true');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('"Đã qua" shows ended, completed and canceled bookings; a null title reads "Đặt giờ" and no order means no link', async () => {
    const user = userEvent.setup();
    list();
    await user.click(screen.getByRole('button', { name: 'Đã qua' }));
    expect(items()).toHaveLength(2);
    const noOrder = items().find((li) => li.textContent.includes('Đặt giờ'));
    expect(noOrder.textContent).toContain('Hoàn thành');
    expect(within(noOrder).queryByRole('link')).toBeNull();
    expect(screen.getByText('Đã hủy')).toBeTruthy();
  });

  it('an unknown status shows as it came', () => {
    list({ bookings: [row({ status: 'RESCHEDULED' })] });
    expect(items()[0].textContent).toContain('RESCHEDULED');
    expect(render(<BookingStatusPill status="X" />).container.textContent).toBe('X');
  });

  it('says so when the chip has nothing, and points to "Xem thêm" while more pages exist', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    list({ bookings: [row()], hasMore: true, onLoadMore });
    await user.click(screen.getByRole('button', { name: 'Đã qua' }));
    expect(screen.getByText('Chưa có lịch đã qua')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it('loading, empty and error states', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const view = list({ isLoading: true });
    expect(screen.getByText('Đang tải lịch đặt…')).toBeTruthy();
    view.unmount();
    const empty = list({ bookings: [] });
    expect(screen.getByText('Bạn chưa có lịch đặt nào')).toBeTruthy();
    empty.unmount();
    list({ bookings: undefined, error: new ApiRequestError({ kind: ErrorKind.SERVER, status: 500 }), onRetry });
    await user.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(onRetry).toHaveBeenCalled();
  });
});

// E13-T08 (ADR-035 D8; store R47): the QR ticket under a confirmed booking.
describe('BookingList ticket', () => {
  const TICKET = { token: 'tk_7YqSecretTokenValue', expiresAt: '2026-11-25T11:00:00Z' };
  const ticketed = (over) => list({ bookings: [row({ ticket: TICKET, ...over })] });

  it('opens the QR as an image with no token text, then hides it', async () => {
    const user = userEvent.setup();
    const { container } = ticketed();
    expect(screen.queryByRole('img')).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Xem vé Sân cầu lông/ }));
    expect(screen.getByRole('img', { name: /^Mã QR vé vào cửa, 2 chỗ/ })).toBeTruthy();
    expect(screen.getByText(/Vé dùng được đến 18:00 25\/11\/2026/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/tk_7Yq/);
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: /^Ẩn vé/ }));
    expect(screen.queryByRole('img')).toBeNull();
  });

  it.each([
    ['has no ticket', { ticket: null }],
    ['is canceled', { status: 'CANCELED', startsAt: '2026-11-26T10:00:00Z', endsAt: '2026-11-26T11:00:00Z' }],
    ['has a ticket whose slot ended', { ticket: { ...TICKET, expiresAt: '2026-11-23T05:00:00Z' } }],
  ])('offers no ticket for a booking that %s', async (_, over) => {
    const user = userEvent.setup();
    ticketed(over);
    if (over.status === 'CANCELED') await user.click(screen.getByRole('button', { name: 'Đã qua' }));
    expect(screen.queryByRole('button', { name: /vé/ })).toBeNull();
  });
});
