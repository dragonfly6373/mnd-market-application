import { vietQrPayload } from '@mnd-market/shared-logic/mocks';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import jsQR from 'jsqr';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { CashPayment, CopyValue, PaymentStatus, QrCode, VietQrPayment, qrModules } from './Payment.jsx';

// ADR-007 D2–D5. The payload is the mock's EMVCo string for the fictional payee (BIN 970000).
const PAYLOAD = vietQrPayload({ bankBin: '970000', accountNumber: '000123456789', amount: 90000, reference: '1041' });
const INSTRUCTIONS = {
  qrPayload: PAYLOAD,
  amount: 90000,
  reference: '1041',
  displayId: '1041',
  payee: { bankName: 'Ngân hàng Thử nghiệm', bankBin: '970000', accountNumber: '000123456789', accountName: 'NGUYEN VAN MAU' },
  state: 'pending_collection',
};

/** Decodes a module grid the way a banking app reads the screen: as pixels. */
function decode(modules, scale = 4) {
  const size = modules.length * scale;
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const value = modules[Math.floor(y / scale)][Math.floor(x / scale)] ? 0 : 255;
      pixels.set([value, value, value, 255], (y * size + x) * 4);
    }
  }
  return jsQR(pixels, size, size)?.data ?? null;
}

/** The grid back from the drawn SVG path (`M{x} {y}h1v1h-1z` per dark module). */
function drawnModules(svg) {
  const size = Number(svg.getAttribute('viewBox').split(' ')[2]);
  const grid = Array.from({ length: size }, () => Array(size).fill(false));
  for (const [, x, y] of svg.querySelector('path').getAttribute('d').matchAll(/M(\d+) (\d+)h1v1h-1z/g)) grid[Number(y)][Number(x)] = true;
  return grid;
}

afterEach(() => vi.restoreAllMocks());

describe('QrCode (ADR-007 D2)', () => {
  it('draws exactly the payload: the drawn code decodes back to the same string', () => {
    render(<QrCode payload={PAYLOAD} label="Mã VietQR chuyển khoản 90.000 ₫" />);
    const svg = screen.getByRole('img', { name: 'Mã VietQR chuyển khoản 90.000 ₫' });
    expect(decode(drawnModules(svg))).toBe(PAYLOAD);
    // A 4-module quiet zone on every side.
    const grid = qrModules(PAYLOAD);
    expect(grid.slice(0, 4).flat().some(Boolean)).toBe(false);
    expect(grid.map((row) => row.slice(0, 4)).flat().some(Boolean)).toBe(false);
  });

  it('changes when the payload changes by one character', () => {
    const other = vietQrPayload({ bankBin: '970000', accountNumber: '000123456789', amount: 90001, reference: '1041' });
    expect(decode(qrModules(other))).toBe(other);
    expect(JSON.stringify(qrModules(other))).not.toBe(JSON.stringify(qrModules(PAYLOAD)));
  });
});

describe('CopyValue (ADR-007 D4)', () => {
  it('copies the exact value and announces it politely', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => {});
    render(<CopyValue label="Nội dung chuyển khoản" value=" MND 1041 " writeText={writeText} />);
    await user.click(screen.getByRole('button', { name: 'Sao chép nội dung chuyển khoản' }));
    expect(writeText).toHaveBeenCalledWith(' MND 1041 ');
    expect(screen.getByRole('status').textContent).toBe('Đã sao chép');
  });

  it('falls back to a selected read-only field when the clipboard refuses or is missing', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<CopyValue label="Số tài khoản" value="000123456789" writeText={vi.fn(async () => Promise.reject(new Error('denied')))} />);
    await user.click(screen.getByRole('button', { name: 'Sao chép số tài khoản' }));
    const field = screen.getByRole('textbox', { name: 'Số tài khoản' });
    expect(field.value).toBe('000123456789');
    expect(field.readOnly).toBe(true);
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 12]);
    expect(screen.getByRole('status').textContent).toBe('Không sao chép tự động được. Hãy sao chép thủ công.');
    unmount();

    vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue(undefined);
    render(<CopyValue label="Số tài khoản" value="000123456789" />);
    await user.click(screen.getByRole('button', { name: 'Sao chép số tài khoản' }));
    expect(screen.getByRole('textbox', { name: 'Số tài khoản' }).value).toBe('000123456789');
  });
});

describe('payment views (ADR-007 D3, D5)', () => {
  it('shows the amount formatted and copies it as the exact whole number (ADR-009 D2)', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => {});
    render(<VietQrPayment instructions={INSTRUCTIONS} writeText={writeText} />);
    expect(screen.getByText(/^90\.000\s₫$/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Sao chép số tiền' }));
    expect(writeText).toHaveBeenCalledWith('90000');
  });

  it('shows the VietQR instructions as received, with save, and no "I have paid" button', async () => {
    const user = userEvent.setup();
    const onSaveQr = vi.fn();
    const { container } = render(<VietQrPayment instructions={INSTRUCTIONS} onSaveQr={onSaveQr} writeText={vi.fn(async () => {})} />);
    expect(screen.getByRole('img', { name: /^Mã VietQR chuyển khoản 90\.000/ })).toBeTruthy();
    expect(screen.getByText('1041')).toBeTruthy();
    expect(screen.getByText('000123456789')).toBeTruthy();
    expect(screen.getByText('NGUYEN VAN MAU')).toBeTruthy();
    expect(screen.getByText('Ngân hàng Thử nghiệm')).toBeTruthy();
    expect(screen.getByText(/Gian hàng sẽ xác nhận khi nhận được tiền/)).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Lưu ảnh mã QR', 'Sao chép số tiền', 'Sao chép số tài khoản', 'Sao chép nội dung chuyển khoản']);
    await user.click(screen.getByRole('button', { name: 'Lưu ảnh mã QR' }));
    expect(onSaveQr).toHaveBeenCalledTimes(1);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('names the bank by its BIN when the name is missing, and leaves out absent payee fields', () => {
    render(<VietQrPayment instructions={{ ...INSTRUCTIONS, payee: { bankName: null, bankBin: '970000', accountNumber: null, accountName: null } }} />);
    expect(screen.getByText('Mã ngân hàng 970000')).toBeTruthy();
    expect(screen.queryByText('Chủ tài khoản')).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Sao chép/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Sao chép số tiền', 'Sao chép nội dung chuyển khoản']);
    expect(screen.queryByRole('button', { name: 'Lưu ảnh mã QR' })).toBeNull();
  });

  it('gives cash instructions by fulfillment mode, and the settled states', async () => {
    const { rerender, container } = render(<CashPayment total={45000} fulfillmentMode="PICKUP" />);
    expect(screen.getByText(/bằng tiền mặt khi nhận món/).textContent).toMatch(/^Thanh toán 45\.000\s₫ bằng tiền mặt khi nhận món\.$/);
    expect(screen.getByText('Bạn đến gian hàng lấy món và thanh toán tại đó.')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    rerender(<CashPayment total={45000} fulfillmentMode="DELIVERY" />);
    expect(screen.getByText('Gian hàng sẽ giao món tận nơi cho bạn.')).toBeTruthy();
    rerender(<PaymentStatus view="captured" />);
    expect(screen.getByText('Gian hàng đã xác nhận nhận tiền')).toBeTruthy();
    rerender(<PaymentStatus view="canceled" />);
    expect(screen.getByText('Đơn hàng đã huỷ')).toBeTruthy();
    rerender(<PaymentStatus view="unavailable" />);
    expect(screen.getByText('Chưa có thông tin chuyển khoản')).toBeTruthy();
    rerender(<PaymentStatus view="anything" />);
    expect(screen.getByText('Đang xử lý')).toBeTruthy();
  });
});
