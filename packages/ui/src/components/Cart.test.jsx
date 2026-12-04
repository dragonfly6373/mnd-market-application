import { ApiRequestError, ErrorKind } from '@mnd-market/shared-logic';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { AddToCart, CartView, cartErrorCopy } from './Cart.jsx';

const NBSP = ' ';
const listing = (variants) => ({ id: 'p1', title: 'Cơm tấm', imageUrl: null, price: 45000, stallId: 's1', stallName: 'Lan', operatingNow: true, fulfillmentModes: [], variants });
const CART = {
  id: 'c1',
  completed: false,
  lineCount: 3,
  items: [
    { id: 'l1', variantId: 'v1', productId: 'p1', title: 'Cơm tấm', variantTitle: 'Phần đặc biệt', imageUrl: null, quantity: 1, unitPrice: 55000 },
    { id: 'l2', variantId: 'v2', productId: 'p2', title: 'Cơm gà', variantTitle: '', imageUrl: null, quantity: 2, unitPrice: 45000 },
  ],
  totals: { subtotal: 145000, total: 145000, complete: true, incompleteReasons: [] },
};
const offline = new ApiRequestError({ status: 0, kind: ErrorKind.NETWORK });

describe('AddToCart (ADR-005 D4)', () => {
  it('adds a single variant directly, names the dish, and can be disabled', async () => {
    const onAdd = vi.fn();
    const { rerender, container } = render(<AddToCart listing={listing([{ id: 'v1', title: '', price: 45000 }])} onAdd={onAdd} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Thêm Cơm tấm vào giỏ' }));
    expect(onAdd).toHaveBeenCalledWith('v1');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
    rerender(<AddToCart listing={listing([{ id: 'v1', title: '', price: 45000 }])} onAdd={onAdd} disabled />);
    expect(screen.getByRole('button', { name: 'Thêm Cơm tấm vào giỏ' }).disabled).toBe(true);
  });

  it('shows "Chọn giờ" for a bookable variant and never adds it without a slot (ADR-017 D2, ADR-019 D4)', async () => {
    const onAdd = vi.fn();
    const onPickSlot = vi.fn();
    const user = userEvent.setup();
    const bookable = new Map([['v2', { resourceId: 'r1', kind: 'court', durationMinutes: 60 }]]);
    const { container } = render(
      <AddToCart listing={listing([{ id: 'v1', title: 'Phần thường', price: 45000 }, { id: 'v2', title: 'Giờ sân', price: 55000 }])} bookable={bookable} onAdd={onAdd} onPickSlot={onPickSlot} />,
    );
    // The first variant is ordinary: "Thêm" as before.
    expect(screen.getByRole('button', { name: 'Thêm Cơm tấm vào giỏ' }).textContent).toBe('Thêm');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Chọn loại Cơm tấm' }), 'v2');
    expect(screen.queryByRole('button', { name: 'Thêm Cơm tấm vào giỏ' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Chọn giờ Cơm tấm' }));
    expect(onPickSlot).toHaveBeenCalledWith('v2');
    expect(onAdd).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('asks which variant when there are several, and shows nothing without one', async () => {
    const onAdd = vi.fn();
    const user = userEvent.setup();
    const { rerender, container } = render(
      <AddToCart listing={listing([{ id: 'v1', title: 'Phần thường', price: 45000 }, { id: 'v2', title: 'Phần đặc biệt', price: 55000 }])} onAdd={onAdd} />,
    );
    const select = screen.getByRole('combobox', { name: 'Chọn loại Cơm tấm' });
    expect([...select.options].map((o) => o.textContent)).toEqual([`Phần thường · 45.000${NBSP}₫`, `Phần đặc biệt · 55.000${NBSP}₫`]);
    await user.selectOptions(select, 'v2');
    await user.click(screen.getByRole('button', { name: 'Thêm Cơm tấm vào giỏ' }));
    expect(onAdd).toHaveBeenCalledWith('v2');
    expect(await axeViolations(container)).toEqual([]);
    rerender(<AddToCart listing={listing([])} onAdd={onAdd} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('CartView (ADR-005 D3, D7)', () => {
  it('shows the backend lines and totals, and changes quantities or removes a line', async () => {
    const onQuantity = vi.fn();
    const onRemove = vi.fn();
    const user = userEvent.setup();
    const { container } = render(<CartView cart={CART} onQuantity={onQuantity} onRemove={onRemove} />);
    const lines = within(screen.getByRole('list', { name: 'Món trong giỏ' })).getAllByRole('listitem');
    expect(lines).toHaveLength(2);
    expect(within(lines[0]).getByText('Phần đặc biệt')).toBeTruthy();
    expect(lines[0].querySelector('.cart-line__price').textContent).toBe(`55.000${NBSP}₫`);
    expect(screen.getByText('Tổng cộng').nextSibling.textContent).toBe(`145.000${NBSP}₫`);
    await user.click(screen.getByRole('button', { name: 'Tăng số lượng Cơm tấm (Phần đặc biệt)' }));
    expect(onQuantity).toHaveBeenLastCalledWith('l1', 2);
    await user.click(screen.getByRole('button', { name: 'Giảm số lượng Cơm gà' }));
    expect(onQuantity).toHaveBeenLastCalledWith('l2', 1);
    await user.click(screen.getByRole('button', { name: 'Xoá Cơm gà khỏi giỏ' }));
    expect(onRemove).toHaveBeenCalledWith('l2');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('keeps the last cart read-only when offline, and explains an empty cart or a closed stall', () => {
    const { rerender } = render(<CartView cart={CART} error={offline} onRetry={() => {}} onQuantity={() => {}} onRemove={() => {}} />);
    expect(screen.getByText('Không có kết nối mạng')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /số lượng|Xoá/ }).every((b) => b.disabled)).toBe(true);

    rerender(<CartView cart={{ ...CART, items: [], lineCount: 0 }} />);
    expect(screen.getByText('Giỏ hàng trống')).toBeTruthy();
    rerender(<CartView cart={null} />);
    expect(screen.getByText('Giỏ hàng trống')).toBeTruthy();

    const closed = new ApiRequestError({ status: 409, kind: ErrorKind.CONFLICT, errors: [{ code: 'stallNotOperating', message: 'x' }] });
    rerender(<CartView cart={{ ...CART, totals: { ...CART.totals, complete: false, incompleteReasons: ['tax_destination_missing'] } }} actionError={closed} onQuantity={() => {}} onRemove={() => {}} />);
    expect(screen.getByText('Gian hàng chưa mở bán')).toBeTruthy();
    expect(screen.getByText('Tổng tiền sẽ được cập nhật trước khi đặt hàng.')).toBeTruthy();
    // Missing delivery details are completed at checkout, so they do not change the total (backend ADR-058 D4).
    rerender(<CartView cart={{ ...CART, totals: { ...CART.totals, complete: false, incompleteReasons: ['fulfillment_missing'] } }} onQuantity={() => {}} onRemove={() => {}} />);
    expect(screen.queryByText('Tổng tiền sẽ được cập nhật trước khi đặt hàng.')).toBeNull();
    expect(cartErrorCopy(offline).title).toBe('Không có kết nối mạng');
  });
});

// E05-T03 (ADR-017 D5; backend E07-T25 built): a booking line shows its slot and hold, and "Chọn lại giờ".
describe('CartView delivery fee (ADR-032 D1)', () => {
  const withFulfillment = (fulfillment, totals) => ({ ...CART, fulfillment, totals: { ...CART.totals, ...totals } });
  const fee = (cart) => {
    render(<CartView cart={cart} onQuantity={() => {}} onRemove={() => {}} />);
    return screen.queryByText('Phí giao hàng')?.nextSibling?.textContent ?? null;
  };

  it('shows the fee as its own row for delivery, "Miễn phí" at 0, and the server total as is', () => {
    expect(fee(withFulfillment({ mode: 'SELF_DELIVERY', address: null, note: '', fee: 10000 }, { shipping: 10000, total: 155000 }))).toBe('10.000\u00a0₫');
    expect(screen.getByText('Tổng cộng').nextSibling.textContent).toBe('155.000\u00a0₫');
  });

  it('says "Miễn phí" for a free stall', () => {
    expect(fee(withFulfillment({ mode: 'SELF_DELIVERY', address: null, note: '', fee: 0 }, {}))).toBe('Miễn phí');
  });

  it('shows no fee row for pickup or before the buyer chooses', () => {
    expect(fee(withFulfillment({ mode: 'PICKUP', address: null, note: '', fee: 0 }, {}))).toBeNull();
    cleanup();
    expect(fee(withFulfillment(null, {}))).toBeNull();
  });
});

describe('CartView with a booking line (ADR-017 D5)', () => {
  const slot = { slotId: 's1', resourceId: 'r1', startsAt: '2026-11-25T10:00:00Z', endsAt: '2026-11-25T11:00:00Z', holdExpiresAt: '2026-11-23T05:45:00Z' };
  const BOOKING_CART = { ...CART, items: [{ id: 'b1', variantId: 'vb', productId: 'pb', title: 'Sân cầu lông', variantTitle: '1 giờ', imageUrl: null, quantity: 2, unitPrice: 150000, booking: slot }], totals: { subtotal: 300000, total: 300000, complete: true, incompleteReasons: [] } };

  const BEFORE_EXPIRY = new Date('2026-11-23T05:30:00Z');

  it('shows the day and the slot in market time, and "Giữ chỗ đến" while the hold lives', async () => {
    const { container } = render(<CartView cart={BOOKING_CART} now={BEFORE_EXPIRY} onQuantity={vi.fn()} onRemove={vi.fn()} onReselect={vi.fn()} />);
    const line = screen.getByRole('listitem');
    // 10:00Z-11:00Z is 17:00-18:00 in Asia/Ho_Chi_Minh; the hold ends at 12:45.
    expect(line.querySelector('.cart-line__booking').textContent).toMatch(/25\/11.*17:00–18:00.*Giữ chỗ đến 12:45/);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('a lapsed hold keeps its slot but does not look live: "Giữ chỗ đã hết hạn", and "Chọn lại giờ" stays', () => {
    render(<CartView cart={BOOKING_CART} now={new Date('2026-11-23T05:45:00Z')} onQuantity={vi.fn()} onRemove={vi.fn()} onReselect={vi.fn()} />);
    expect(screen.getByText('Giữ chỗ đã hết hạn')).toBeTruthy();
    expect(screen.queryByText(/Giữ chỗ đến/)).toBeNull();
    expect(screen.getByRole('listitem').querySelector('.cart-line__booking').textContent).toMatch(/17:00–18:00/);
    expect(screen.getByRole('button', { name: 'Chọn lại giờ' })).toBeTruthy();
  });

  it('shows no hold text without an expiry', () => {
    render(<CartView cart={{ ...BOOKING_CART, items: [{ ...BOOKING_CART.items[0], booking: { ...slot, holdExpiresAt: null } }] }} onQuantity={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.queryByText(/Giữ chỗ đến/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Chọn lại giờ' })).toBeNull();
  });

  it('"Chọn lại giờ" hands the line over; an ordinary line has none', async () => {
    const onReselect = vi.fn();
    const user = userEvent.setup();
    render(<CartView cart={{ ...BOOKING_CART, items: [...BOOKING_CART.items, CART.items[1]] }} onQuantity={vi.fn()} onRemove={vi.fn()} onReselect={onReselect} />);
    await user.click(screen.getByRole('button', { name: 'Chọn lại giờ' }));
    expect(onReselect).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1' }));
    expect(screen.getAllByRole('button', { name: 'Chọn lại giờ' })).toHaveLength(1);
  });

  it('words a booking refusal by its reason and leaves other conflicts to the generic copy', () => {
    const refusal = (reason) => new ApiRequestError({ status: 409, kind: ErrorKind.CONFLICT, errors: [{ code: 'DOMAIN_CONFLICT', message: 'x', ...(reason ? { reason } : {}) }] });
    expect(cartErrorCopy(refusal('slotFull')).description).toBe('Giờ này đã hết chỗ, vui lòng chọn giờ khác.');
    expect(cartErrorCopy(refusal('holdLapsed')).description).toBe('Giữ chỗ đã hết hạn, vui lòng chọn lại giờ.');
    expect(cartErrorCopy(refusal(null)).title).not.toBe('Chưa giữ được chỗ');
  });
});
