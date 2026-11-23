import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode, useEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { ConfirmDialog, useConfirm } from './ConfirmDialog.jsx';

// The D6 stall-switch wording (Storefront SAD §6).
const STALL_SWITCH = {
  title: 'Giỏ hàng đang có món của Bếp Cô Ba',
  description: 'Mỗi giỏ hàng chỉ gồm món của một gian hàng.',
  cancelLabel: 'Giữ giỏ hàng hiện tại',
  confirmLabel: 'Tạo giỏ hàng mới',
  destructive: true,
};

function Harness({ onAnswer }) {
  const [confirm, dialog] = useConfirm();
  return (
    <>
      <button type="button" onClick={async () => onAnswer(await confirm(STALL_SWITCH))}>
        Thêm vào giỏ
      </button>
      <a href="#after">Liên kết phía sau</a>
      {dialog}
    </>
  );
}

function setup({ strict = false } = {}) {
  const onAnswer = vi.fn();
  const user = userEvent.setup();
  const ui = <Harness onAnswer={onAnswer} />;
  const view = render(strict ? <StrictMode>{ui}</StrictMode> : ui);
  const trigger = screen.getByRole('button', { name: 'Thêm vào giỏ' });
  const open = () => user.click(trigger);
  return { ...view, onAnswer, user, trigger, open };
}

const keep = () => screen.getByRole('button', { name: STALL_SWITCH.cancelLabel });
const start = () => screen.getByRole('button', { name: STALL_SWITCH.confirmLabel });

describe('ConfirmDialog', () => {
  it('is a named, described modal dialog with the safe action focused first', async () => {
    const { open, container } = setup();
    await open();

    const dialog = screen.getByRole('dialog', { name: STALL_SWITCH.title });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dialog.getAttribute('aria-describedby')).textContent).toBe(STALL_SWITCH.description);
    expect(document.activeElement).toBe(keep());
    expect(await axeViolations(container)).toEqual([]);
  });

  it('keeps focus inside: Tab and Shift+Tab cycle between its buttons', async () => {
    const { open, user } = setup();
    await open();

    await user.tab();
    expect(document.activeElement).toBe(start());
    await user.tab();
    expect(document.activeElement).toBe(keep());
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(start());
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(keep());
  });

  it.each([
    ['the safe action', async ({ user }) => user.click(keep()), false],
    ['Escape', async ({ user }) => user.keyboard('{Escape}'), false],
    ['a click on the backdrop', async ({ user }) => user.click(screen.getByRole('dialog')), false],
    ['the confirm action', async ({ user }) => user.click(start()), true],
  ])('resolves %s as %s, closes, and returns focus to the trigger', async (_name, act, expected) => {
    const ctx = setup();
    await ctx.open();
    await act(ctx);

    expect(ctx.onAnswer).toHaveBeenCalledTimes(1);
    expect(ctx.onAnswer).toHaveBeenCalledWith(expected);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(ctx.trigger);
  });

  it('does not treat a click inside the panel as a backdrop click', async () => {
    const { open, user, onAnswer } = setup();
    await open();
    await user.click(screen.getByText(STALL_SWITCH.description));

    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog').isConnected).toBe(true);
  });

  it('works the same under StrictMode (effects run twice)', async () => {
    const { open, user, onAnswer, trigger } = setup({ strict: true });
    await open();
    expect(document.activeElement).toBe(keep());
    await user.keyboard('{Escape}');

    expect(onAnswer).toHaveBeenCalledExactlyOnceWith(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('answers once even if Escape is followed by the native cancel event', () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog open title="Xác nhận" onConfirm={() => {}} onCancel={onCancel} />);
    const dialog = screen.getByRole('dialog');
    act(() => {
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('settles a pending confirm as false when a newer one replaces it, or when the owner unmounts', async () => {
    let confirm;
    function Owner({ onReady }) {
      const [ownConfirm] = useConfirm();
      useEffect(() => onReady(ownConfirm), [ownConfirm, onReady]);
      return null;
    }
    const { unmount } = render(<Owner onReady={(fn) => (confirm = fn)} />);
    let first;
    act(() => {
      first = confirm({ title: 'Một' });
    });
    let second;
    act(() => {
      second = confirm({ title: 'Hai' });
    });
    await expect(first).resolves.toBe(false);
    unmount();
    await expect(second).resolves.toBe(false);
  });

  it('renders nothing while closed and uses default Vietnamese labels', () => {
    function Toggle() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Mở
          </button>
          <ConfirmDialog open={open} title="Xác nhận" onConfirm={() => setOpen(false)} onCancel={() => setOpen(false)} />
        </>
      );
    }
    render(<Toggle />);
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => screen.getByRole('button', { name: 'Mở' }).click());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.getByRole('button', { name: 'Đồng ý' }).isConnected).toBe(true);
  });
});
