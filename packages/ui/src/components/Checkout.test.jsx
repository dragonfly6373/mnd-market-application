import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { CheckoutForm } from './Checkout.jsx';

const STALL = { name: 'Bếp Cô Ba', locationLabel: 'Block A, Kiot 01', fulfillmentModes: ['PICKUP', 'SELF_DELIVERY'] };
const METHODS = ['cod', 'vietqr_direct'];

describe('CheckoutForm (ADR-006 D1, D3, D8; ADR-011)', () => {
  it('asks for the mode, the address only for delivery, a note, and the payment method, then submits the values', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    const { container } = render(<CheckoutForm stall={STALL} paymentMethods={METHODS} onSubmit={onSubmit} />);
    expect(screen.getByRole('group', { name: 'Cách nhận món' })).toBeTruthy();
    const pickup = screen.getByRole('radio', { name: 'Tự đến lấy' });
    expect(document.getElementById(pickup.getAttribute('aria-describedby')).textContent).toBe('Tại Block A, Kiot 01');
    expect(screen.queryByRole('textbox', { name: 'Block hoặc toà nhà' })).toBeNull();
    expect(screen.queryAllByRole('radio', { checked: true })).toEqual([]);

    await user.click(screen.getByRole('radio', { name: 'Giao tận nơi' }));
    await user.type(screen.getByRole('textbox', { name: 'Block hoặc toà nhà' }), 'Block A2');
    await user.type(screen.getByRole('textbox', { name: 'Số căn hộ' }), '04.12');
    await user.type(screen.getByRole('textbox', { name: 'Ghi chú cho gian hàng (không bắt buộc)' }), 'Ít cay');
    await user.click(screen.getByRole('radio', { name: 'Chuyển khoản VietQR' }));
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
    expect(onSubmit).toHaveBeenCalledWith({ mode: 'SELF_DELIVERY', block: 'Block A2', unit: '04.12', note: 'Ít cay', paymentMethod: 'vietqr_direct' });
  });

  it('starts from the saved details, preselects a single mode, shows field errors on their fields, and focuses the first', async () => {
    const { rerender, container } = render(
      <CheckoutForm stall={{ ...STALL, fulfillmentModes: ['SELF_DELIVERY'] }} paymentMethods={METHODS} initial={{ block: 'A2', unit: '', paymentMethod: 'cod' }} onSubmit={() => {}} />,
    );
    expect(screen.getByRole('radio', { name: 'Giao tận nơi' }).checked).toBe(true);
    expect(screen.getByRole('textbox', { name: 'Block hoặc toà nhà' }).value).toBe('A2');
    expect(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }).checked).toBe(true);

    rerender(
      <CheckoutForm stall={{ ...STALL, fulfillmentModes: ['SELF_DELIVERY'] }} paymentMethods={METHODS} initial={{ block: 'A2', unit: '', paymentMethod: 'cod' }} onSubmit={() => {}} fieldErrors={{ 'address.unit': 'Nhập số căn hộ.' }} />,
    );
    const unit = screen.getByRole('textbox', { name: 'Số căn hộ' });
    expect(unit.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(unit.getAttribute('aria-describedby')).textContent).toBe('Nhập số căn hộ.');
    expect(document.activeElement).toBe(unit);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('says the stall takes no payment now, and cannot be submitted, when the cart offers no method (ADR-011 D1)', async () => {
    const onSubmit = vi.fn();
    const { container } = render(<CheckoutForm stall={STALL} paymentMethods={[]} initial={{ mode: 'PICKUP', paymentMethod: 'cod' }} onSubmit={onSubmit} />);
    const group = screen.getByRole('group', { name: 'Thanh toán' });
    expect(group.textContent).toBe('Thanh toánGian hàng chưa nhận thanh toán lúc này. Vui lòng quay lại sau.');
    expect(screen.queryAllByRole('radio', { name: /Tiền mặt|VietQR/ })).toEqual([]);
    expect(screen.getByRole('button', { name: 'Đặt hàng' }).disabled).toBe(true);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('focuses the payment choices for a payment error, and cannot be submitted twice while pending', async () => {
    const onSubmit = vi.fn();
    render(<CheckoutForm stall={STALL} paymentMethods={METHODS} onSubmit={onSubmit} fieldErrors={{ providerId: 'Chọn cách thanh toán.' }} />);
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    const { rerender } = render(<CheckoutForm stall={STALL} paymentMethods={METHODS} onSubmit={onSubmit} pending />);
    const busy = screen.getByRole('button', { name: 'Đang đặt hàng…' });
    expect(busy.disabled).toBe(true);
    rerender(<CheckoutForm stall={STALL} paymentMethods={METHODS} onSubmit={onSubmit} pending />);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('CheckoutForm delivery fee (ADR-032 D1)', () => {
  const hint = () => screen.getByRole('radio', { name: 'Giao tận nơi' }).closest('.choice').textContent;

  it('shows the fee next to "Giao tận nơi" only once delivery is chosen and the fee is known', async () => {
    const user = userEvent.setup();
    render(<CheckoutForm stall={STALL} paymentMethods={METHODS} onSubmit={() => {}} deliveryFee={10000} />);
    expect(hint()).not.toContain('Phí giao hàng');
    await user.click(screen.getByRole('radio', { name: 'Giao tận nơi' }));
    expect(hint()).toContain('Phí giao hàng: 10.000\u00a0₫.');
  });

  it('says "Miễn phí" at 0 and shows nothing while the fee is unknown', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<CheckoutForm stall={STALL} paymentMethods={METHODS} onSubmit={() => {}} deliveryFee={0} initial={{ mode: 'SELF_DELIVERY' }} />);
    expect(hint()).toContain('Phí giao hàng: Miễn phí.');
    rerender(<CheckoutForm stall={STALL} paymentMethods={METHODS} onSubmit={() => {}} deliveryFee={null} initial={{ mode: 'SELF_DELIVERY' }} />);
    expect(hint()).not.toContain('Phí giao hàng');
    await user.click(screen.getByRole('radio', { name: 'Tự đến lấy' }));
    expect(hint()).not.toContain('Phí giao hàng');
  });
});

describe('CheckoutForm with the wallet covering the whole total (ADR-031 D8)', () => {
  it('hides the payment step, says why, and submits from the wallet without a method', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    const { container } = render(<CheckoutForm stall={{ ...STALL, fulfillmentModes: ['PICKUP'] }} paymentMethods={METHODS} onSubmit={onSubmit} fullCredit />);
    expect(screen.queryByRole('group', { name: 'Thanh toán' })).toBeNull();
    expect(screen.getByTestId('full-credit').textContent).toMatch(/Số dư ví đã trả đủ/);
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Đặt hàng bằng số dư ví' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ mode: 'PICKUP', paymentMethod: '' }));
  });

  it('can submit with no offered method when fully covered, but not otherwise', () => {
    const { rerender } = render(<CheckoutForm stall={STALL} paymentMethods={[]} onSubmit={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Đặt hàng' }).disabled).toBe(true);
    rerender(<CheckoutForm stall={STALL} paymentMethods={[]} onSubmit={vi.fn()} fullCredit />);
    expect(screen.getByRole('button', { name: 'Đặt hàng bằng số dư ví' }).disabled).toBe(false);
  });

  it('tells the page which payment method the buyer picked', async () => {
    const onPaymentChange = vi.fn();
    render(<CheckoutForm stall={STALL} paymentMethods={METHODS} onSubmit={() => {}} onPaymentChange={onPaymentChange} />);
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Tiền mặt khi nhận hàng' }));
    expect(onPaymentChange).toHaveBeenCalledWith('cod');
  });
});
