import { ApiRequestError, ErrorKind } from '@mnd-market/shared-logic';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { OrderDetail, OrderList, OrderStatus } from './Orders.jsx';

// E02-T10 (Storefront SAD §4 J7; ADR-003 D5). Orders as shared-logic's toOrderSummary() and toOrder() return them.
const NBSP = '\u00a0';
const ROWS = [
  { id: 'o2', displayId: '1043', storeId: 'st_1', total: 90000, buyerStatus: 'awaiting_payment_confirmation', itemCount: 1, createdAt: '2026-11-23T05:33:00Z', stallName: 'Cơm Nhà Lan' },
  { id: 'o1', displayId: '921', storeId: 'st_9', total: 25000, buyerStatus: 'mystery', itemCount: 1, createdAt: '2026-11-02T05:00:00Z', stallName: null },
];
const ORDER = {
  id: 'o2',
  displayId: '1043',
  storeId: 'st_1',
  total: 95000,
  providerId: 'cod',
  paymentState: 'pending_collection',
  buyerStatus: 'out_for_delivery',
  fulfillmentMode: 'DELIVERY',
  lines: [
    { title: 'Cơm tấm', variantTitle: 'Phần đặc biệt', quantity: 1, unitPrice: 55000, subtotal: 55000 },
    { title: 'Trà tắc', variantTitle: null, quantity: 2, unitPrice: 20000, subtotal: 40000 },
  ],
  deliveryAddress: { block: 'Block A2', unit: '04.12' },
  createdAt: '2026-11-23T05:33:00Z',
  canceledAt: null,
};
const STALL = { name: 'Cơm Nhà Lan', locationLabel: 'Block B, Kiot 03' };
const link = (order, content) => (
  <a href={`/orders/${order.id}`} className="order-row">
    {content}
  </a>
);

describe('OrderStatus', () => {
  it('shows the Vietnamese wording, and "Đang xử lý" for an unknown value', () => {
    const { rerender } = render(<OrderStatus status="ready_for_pickup" />);
    expect(screen.getByText('Sẵn sàng để nhận')).toBeTruthy();
    rerender(<OrderStatus status="something_new" />);
    expect(screen.getByText('Đang xử lý')).toBeTruthy();
  });
});

describe('OrderList row extra (E13-T01)', () => {
  it('renders the extra lines of each row inside its link, and none by default', () => {
    const { rerender } = render(<OrderList orders={ROWS} renderOrderLink={link} />);
    expect(screen.queryByText('Trả hàng của #1043')).toBeNull();
    rerender(<OrderList orders={ROWS} renderOrderLink={link} renderRowExtra={(order) => <span>Trả hàng của #{order.displayId}</span>} />);
    expect(screen.getByRole('link', { name: /Trả hàng của #1043/ }).getAttribute('href')).toBe('/orders/o2');
    expect(screen.getByRole('link', { name: /Trả hàng của #921/ })).toBeTruthy();
  });
});

describe('OrderList', () => {
  it('lists each order with its number, stall, market time, status and total, each a link', async () => {
    const { container } = render(<OrderList orders={ROWS} renderOrderLink={link} />);
    const list = screen.getByRole('list', { name: 'Đơn hàng' });
    const [first, second] = within(list).getAllByRole('link');
    expect(first.getAttribute('href')).toBe('/orders/o2');
    expect(first.textContent).toBe(`Đơn hàng #1043Cơm Nhà Lan12:33 23/11/2026Chờ gian hàng xác nhận thanh toán90.000${NBSP}₫`);
    // No stall name when the lookup failed; an unknown status reads neutrally.
    expect(second.textContent).toBe(`Đơn hàng #92112:00 02/11/2026Đang xử lý25.000${NBSP}₫`);
    expect(screen.getByRole('status').textContent).toBe('2 đơn hàng');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('loads more while pages remain, and keeps the orders when a later page fails', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    const { rerender } = render(<OrderList orders={ROWS} hasMore onLoadMore={onLoadMore} renderOrderLink={link} />);
    expect(screen.getByRole('status').textContent).toBe('Đang hiện 2 đơn hàng, còn thêm');
    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    expect(onLoadMore).toHaveBeenCalledOnce();
    rerender(<OrderList orders={ROWS} hasMore isLoadingMore renderOrderLink={link} />);
    expect(screen.getByRole('button', { name: 'Đang tải…' }).disabled).toBe(true);
    rerender(<OrderList orders={ROWS} hasMore error={new ApiRequestError({ kind: ErrorKind.NETWORK, status: 0 })} onRetry={() => {}} renderOrderLink={link} />);
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('alert').textContent).toContain('Không có kết nối mạng');
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull();
  });

  it('shows loading, error with retry, and empty states', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { rerender } = render(<OrderList isLoading renderOrderLink={link} />);
    expect(screen.getByRole('status').textContent).toBe('Đang tải đơn hàng…');
    rerender(<OrderList error={new ApiRequestError({ kind: ErrorKind.SERVER, status: 503 })} onRetry={onRetry} renderOrderLink={link} />);
    await user.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(onRetry).toHaveBeenCalledOnce();
    rerender(<OrderList orders={[]} renderOrderLink={link} emptyAction={<a href="/">Về trang chủ</a>} />);
    expect(screen.getByText('Bạn chưa có đơn hàng nào')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toBeTruthy();
  });
});

describe('OrderDetail delivery fee (ADR-032 D4)', () => {
  it('shows "Phí giao hàng" above the total only when it is above 0', () => {
    const { rerender } = render(<OrderDetail order={{ ...ORDER, shippingTotal: 10000 }} stall={STALL} />);
    expect(screen.getByText('Phí giao hàng').nextSibling.textContent).toBe(`10.000${NBSP}₫`);
    rerender(<OrderDetail order={{ ...ORDER, shippingTotal: 0 }} stall={STALL} />);
    expect(screen.queryByText('Phí giao hàng')).toBeNull();
  });
});

describe('OrderDetail', () => {
  it('shows the status, stall, lines, total, the buyer’s address and the time, with the contact note', async () => {
    const { container } = render(<OrderDetail order={ORDER} stall={STALL} />);
    expect(screen.getByText('Đang giao')).toBeTruthy();
    expect(screen.getByText('Đặt lúc 12:33 23/11/2026')).toBeTruthy();
    const stall = screen.getByRole('region', { name: 'Gian hàng' });
    expect(stall.textContent).toBe('Gian hàngCơm Nhà LanBlock B, Kiot 03');
    const lines = within(screen.getByRole('region', { name: 'Món đã đặt' })).getAllByRole('listitem');
    expect(lines.map((li) => li.textContent)).toEqual([`Cơm tấmPhần đặc biệt1 × 55.000${NBSP}₫55.000${NBSP}₫`, `Trà tắc2 × 20.000${NBSP}₫40.000${NBSP}₫`]);
    expect(screen.getByText('Tổng cộng').nextSibling.textContent).toBe(`95.000${NBSP}₫`);
    expect(screen.getByRole('region', { name: 'Nhận hàng' }).textContent).toBe('Nhận hàngGiao tận nơi: Block A2, 04.12');
    expect(screen.getByText('Cần huỷ hoặc thay đổi đơn hàng? Vui lòng liên hệ trực tiếp gian hàng.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('still shows the order without the stall, words pickup, and drops the note once the order has ended', () => {
    const pickup = { ...ORDER, buyerStatus: 'completed', fulfillmentMode: 'PICKUP', deliveryAddress: null, lines: [] };
    const { rerender } = render(<OrderDetail order={pickup} stall={null} />);
    expect(screen.queryByRole('region', { name: 'Gian hàng' })).toBeNull();
    expect(screen.getByText('Tự đến lấy tại gian hàng')).toBeTruthy();
    expect(screen.getByText('Chưa có thông tin món.')).toBeTruthy();
    expect(screen.queryByText(/Vui lòng liên hệ trực tiếp gian hàng/)).toBeNull();
    rerender(<OrderDetail order={pickup} stall={STALL} paymentAction={<a href="/orders/o2/payment">Xem thông tin thanh toán</a>} />);
    expect(screen.getByText('Tự đến lấy tại Block B, Kiot 03')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Xem thông tin thanh toán' })).toBeTruthy();
  });
});
