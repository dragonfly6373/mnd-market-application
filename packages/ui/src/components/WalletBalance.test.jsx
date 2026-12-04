import { act, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WalletBalance } from './Account.jsx';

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
