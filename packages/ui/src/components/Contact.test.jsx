import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { ZALO_CONTACT_HINT, ZaloContactButton, ZaloContactHint } from './Contact.jsx';

// Contact via Zalo (Storefront SAD §8; ADR-003 D6; E02-T11).
describe('ZaloContactHint', () => {
  it('is text only, with no control', async () => {
    const { container } = render(<ZaloContactHint />);
    expect(screen.getByText(ZALO_CONTACT_HINT)).toBeTruthy();
    expect(container.querySelector('a, button')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('ZaloContactButton', () => {
  it('runs the action once per click and is disabled while it runs', async () => {
    const user = userEvent.setup();
    let finish;
    const onOpen = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    const { container } = render(<ZaloContactButton onOpen={onOpen} />);
    const button = screen.getByRole('button', { name: 'Liên hệ qua Zalo' });
    await user.click(button);
    expect(button.disabled).toBe(true);
    finish();
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(onOpen).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows a failure, then clears it when the next try works', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn().mockRejectedValueOnce(new Error('not in Zalo')).mockResolvedValueOnce();
    render(<ZaloContactButton onOpen={onOpen} />);
    await user.click(screen.getByRole('button', { name: 'Liên hệ qua Zalo' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Không mở được Zalo. Vui lòng thử lại.');
    await user.click(screen.getByRole('button', { name: 'Liên hệ qua Zalo' }));
    await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
