import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { WalletCredit } from './WalletCredit.jsx';

describe('WalletCredit (ADR-031 D2, D4, D7)', () => {
  it('opens with the suggested amount, applies only on the button, and has no accessibility violations', async () => {
    const onApply = vi.fn().mockResolvedValue(true);
    const user = userEvent.setup();
    const { container } = render(<WalletCredit credit={0} suggested={90000} onApply={onApply} onRemove={vi.fn()} />);
    const field = screen.getByRole('textbox', { name: 'Dùng số dư ví (đồng)' });
    expect(field.value).toBe('90000');
    expect(onApply).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
    await user.clear(field);
    await user.type(field, '30000');
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(onApply).toHaveBeenCalledWith('30000');
    expect(screen.queryByRole('button', { name: 'Bỏ số dư' })).toBeNull();
  });

  it('shows the applied credit with a remove button, the balance when known, and a refusal', async () => {
    const onRemove = vi.fn().mockResolvedValue(true);
    const user = userEvent.setup();
    render(<WalletCredit credit={30000} balance={120000} error="Số dư ví khả dụng không đủ cho số tiền này. Hãy nhập số nhỏ hơn." onApply={vi.fn()} onRemove={onRemove} />);
    expect(screen.getByRole('status').textContent).toMatch(/Đã dùng số dư ví/);
    expect(screen.getByTestId('wallet-balance').textContent).toMatch(/Số dư khả dụng/);
    expect(screen.getByRole('alert').textContent).toMatch(/không đủ/);
    expect(screen.getByRole('textbox', { name: 'Đổi số tiền dùng từ ví' }).value).toBe('');
    await user.click(screen.getByRole('button', { name: 'Bỏ số dư' }));
    expect(onRemove).toHaveBeenCalled();
  });

  it('hides the balance line when it is unknown and locks the controls while pending', () => {
    render(<WalletCredit credit={0} pending onApply={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.queryByTestId('wallet-balance')).toBeNull();
    expect(screen.getByRole('button', { name: 'Đang kiểm tra…' }).disabled).toBe(true);
  });
});
