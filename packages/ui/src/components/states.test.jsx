import { ApiRequestError, ErrorKind } from '@mnd-market/shared-logic';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { EmptyState, ErrorState, LoadingState, errorCopy } from './states.jsx';

const apiError = (kind, status, requestId = 'req-42') => new ApiRequestError({ status, kind, errors: [], requestId });
const icon = (container) => container.querySelector('.state__icon').className;

describe('LoadingState', () => {
  it('announces loading politely with a default label', () => {
    render(<LoadingState />);
    expect(screen.getByRole('status').textContent).toBe('Đang tải…');
  });

  it('draws its spinner in CSS, with no icon-font glyph that could shift when the font arrives (E02-T21)', async () => {
    const { container } = render(<LoadingState label="Đang tải món…" />);
    const spinner = container.querySelector('.state__icon');
    expect(spinner.className).toBe('spinner state__icon');
    expect(spinner.getAttribute('aria-hidden')).toBe('true');
    expect(spinner.textContent).toBe('');
    expect(container.querySelector('.mdi')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Đang tải món…');
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('EmptyState', () => {
  it('shows the title, description, and action, with a decorative icon', async () => {
    const { container } = render(<EmptyState icon="cart-outline" title="Giỏ hàng trống" description="Thêm món để đặt." action={<button type="button">Xem món</button>} />);
    expect(screen.getByText('Giỏ hàng trống')).toBeTruthy();
    expect(screen.getByText('Thêm món để đặt.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Xem món' })).toBeTruthy();
    expect(icon(container)).toContain('mdi-cart-outline');
    expect(container.querySelector('.mdi').getAttribute('aria-hidden')).toBe('true');
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('ErrorState', () => {
  it('has copy for every error kind, and a generic fallback', () => {
    for (const kind of Object.values(ErrorKind)) expect(errorCopy({ kind }).title, kind).not.toBe(errorCopy(null).title);
    expect(errorCopy(new Error('boom')).title).toBe('Đã có lỗi xảy ra');
  });

  it('explains a network failure and offers a retry', async () => {
    const onRetry = vi.fn();
    const { container } = render(<ErrorState error={apiError(ErrorKind.NETWORK, 0)} onRetry={onRetry} />);
    expect(screen.getByRole('alert').textContent).toContain('Không có kết nối mạng');
    expect(icon(container)).toContain('mdi-wifi-off');
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await axeViolations(container)).toEqual([]);
  });

  it.each([ErrorKind.NOT_FOUND, ErrorKind.UNAUTHORIZED, ErrorKind.FORBIDDEN, ErrorKind.VALIDATION, ErrorKind.UNPROCESSABLE])(
    'offers no retry for %s, which retrying cannot fix',
    (kind) => {
      render(<ErrorState error={apiError(kind, 400)} onRetry={() => {}} />);
      expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
    },
  );

  it.each([ErrorKind.SERVER, ErrorKind.RATE_LIMITED, ErrorKind.CONFLICT])('offers a retry for %s', (kind) => {
    render(<ErrorState error={apiError(kind, 500)} onRetry={() => {}} />);
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });

  it('chooses copy by kind, never by the backend message', () => {
    const error = new ApiRequestError({ status: 404, kind: ErrorKind.NOT_FOUND, errors: [{ code: 'STALL_NOT_FOUND', message: 'stall 9 missing in db' }], requestId: null });
    render(<ErrorState error={error} />);
    expect(screen.getByRole('alert').textContent).toContain('Không tìm thấy');
    expect(screen.getByRole('alert').textContent).not.toContain('stall 9');
  });

  it('shows the request ID for support, and nothing when there is none', () => {
    const { unmount } = render(<ErrorState error={apiError(ErrorKind.SERVER, 503, 'req-42')} />);
    expect(screen.getByText('Mã yêu cầu: req-42')).toBeTruthy();
    unmount();
    render(<ErrorState error={new Error('boom')} />);
    expect(screen.queryByText(/Mã yêu cầu/)).toBeNull();
    expect(screen.getByRole('alert').textContent).not.toContain('boom');
  });

  it('accepts a custom title', () => {
    render(<ErrorState error={apiError(ErrorKind.SERVER, 500)} title="Không tải được gian hàng" />);
    expect(screen.getByRole('alert').textContent).toContain('Không tải được gian hàng');
  });
});
