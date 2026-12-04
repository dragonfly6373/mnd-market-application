import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WalletBalance } from './Account.jsx';

// E13-T05 (ADR-035 D5, store R45): the countdown to the earliest live hold.
const WALLET = { balance: 150000, regular: 100000, bonus: 50000, held: 30000, heldUntil: '2026-12-04T08:42:10Z', available: 120000 };

describe('WalletBalance hold countdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse('2026-12-04T08:40:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('counts down to heldUntil in market time and asks for a new read once when it passes', () => {
    const onHoldEnded = vi.fn();
    render(<WalletBalance wallet={WALLET} onRetry={vi.fn()} onHoldEnded={onHoldEnded} />);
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
    const { rerender } = render(<WalletBalance wallet={{ ...WALLET, held: 0, heldUntil: null }} onRetry={vi.fn()} />);
    expect(screen.queryByTestId('wallet-hold-countdown')).toBeNull();
    expect(screen.queryByText(/Đang giữ cho giỏ hàng/)).toBeNull();
    rerender(<WalletBalance wallet={{ ...WALLET, heldUntil: null }} onRetry={vi.fn()} />);
    expect(screen.getByText(/Đang giữ cho giỏ hàng hoặc đơn hàng/)).toBeTruthy();
    expect(screen.queryByTestId('wallet-hold-countdown')).toBeNull();
  });
});
