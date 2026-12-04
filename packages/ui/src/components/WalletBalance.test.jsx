import { act, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WalletBalance, WalletHistory } from './Account.jsx';

// E13-T05 (ADR-035 D5, store R45): the countdown to the earliest live hold.
const WALLET = { balance: 150000, regular: 100000, bonus: 50000, held: 30000, heldUntil: '2026-12-04T08:42:10Z', available: 120000 };

/** The page's wiring: a clock ticking each second (the apps use shared-logic `useNow`) passed down. */
function Screen({ wallet, onHoldEnded }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  return <WalletBalance wallet={wallet} onRetry={vi.fn()} now={now} onHoldEnded={onHoldEnded} />;
}

describe('WalletBalance hold countdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse('2026-12-04T08:40:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('counts down to heldUntil in market time and asks for a new read once when it passes', () => {
    const onHoldEnded = vi.fn();
    render(<Screen wallet={WALLET} onHoldEnded={onHoldEnded} />);
    expect(screen.getByTestId('wallet-hold-countdown').textContent).toBe('Giữ đến 15:42, còn 02:10');
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByTestId('wallet-hold-countdown').textContent).toBe('Giữ đến 15:42, còn 01:10');
    expect(onHoldEnded).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(71_000));
    expect(screen.getByTestId('wallet-hold-countdown').textContent).toBe('Số dư đang giữ đã hết hạn giữ.');
    expect(onHoldEnded).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(10_000));
    expect(onHoldEnded).toHaveBeenCalledTimes(1);
  });

  it('shows no countdown without a live hold or without heldUntil', () => {
    const { rerender } = render(<Screen wallet={{ ...WALLET, held: 0, heldUntil: null }} />);
    expect(screen.queryByTestId('wallet-hold-countdown')).toBeNull();
    expect(screen.queryByText(/Đang giữ cho giỏ hàng/)).toBeNull();
    rerender(<Screen wallet={{ ...WALLET, heldUntil: null }} />);
    expect(screen.getByText(/Đang giữ cho giỏ hàng hoặc đơn hàng/)).toBeTruthy();
    expect(screen.queryByTestId('wallet-hold-countdown')).toBeNull();
  });
});

// E13-T04 (ADR-035 D4): the read-only history states.
describe('WalletHistory', () => {
  const props = { onRetry: vi.fn(), hasMore: false, isLoadingMore: false, onLoadMore: vi.fn(), renderOrderLink: (item, content) => <a href={`/orders/${item.orderId}`}>{content}</a> };
  const row = (over) => ({ id: 'w1', type: 'BONUS', label: 'Thưởng vào ví', amount: 50000, orderId: null, orderDisplayId: null, createdAt: '2026-12-04T08:00:00Z', ...over });

  it('shows loading, an error with retry, and the empty state', () => {
    const { rerender } = render(<WalletHistory {...props} isLoading transactions={undefined} />);
    expect(screen.getByText('Đang tải lịch sử ví…')).toBeTruthy();
    rerender(<WalletHistory {...props} isLoading={false} error={new Error('x')} transactions={undefined} />);
    expect(screen.getByRole('button', { name: /Thử lại/ })).toBeTruthy();
    rerender(<WalletHistory {...props} isLoading={false} error={null} transactions={[]} />);
    expect(screen.getByText('Ví chưa có giao dịch nào')).toBeTruthy();
  });

  it('shows a credit with a plus, a spend with a minus, the order link only when there is an order, and the fallback label', () => {
    render(<WalletHistory {...props} isLoading={false} error={null} transactions={[row({ id: 'a' }), row({ id: 'b', label: 'Giao dịch ví', amount: -10000, orderId: 'o9', orderDisplayId: '909' }), row({ id: 'c', amount: -5000, orderId: 'o8', orderDisplayId: null })]} />);
    expect(screen.getByText(/^\+50\.000/)).toBeTruthy();
    expect(screen.getByText(/^-10\.000/)).toBeTruthy();
    expect(screen.getByText('Giao dịch ví')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Đơn hàng #909' }).getAttribute('href')).toBe('/orders/o9');
    expect(screen.getByRole('link', { name: 'Đơn hàng' }).getAttribute('href')).toBe('/orders/o8');
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });
});
