import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { IdentityLink } from './IdentityLink.jsx';

// The link offer and code screens (ADR-014), with fake actions and a fake clock (the 60 s resend and the 5 min expiry).
const challenge = (at) => ({ ok: true, challengeId: 'otp_1', maskedPhone: '+84******001', expiresAt: at + 5 * 60 * 1000 });

function setup(overrides = {}) {
  let clock = 1_000_000;
  const props = {
    onRequestCode: vi.fn(async () => challenge(clock)),
    onComplete: vi.fn(async () => ({ ok: true, signedIn: true })),
    onSignInAgain: vi.fn(async () => ({ ok: true })),
    onSkip: vi.fn(),
    onDone: vi.fn(),
    now: () => clock,
    ...overrides,
  };
  const view = render(<IdentityLink {...props} />);
  return { ...props, ...view, advance: (ms) => (clock += ms) };
}

afterEach(() => vi.useRealTimers());

describe('IdentityLink', () => {
  it('offers the link, and "Để sau" leaves without asking for anything', async () => {
    const user = userEvent.setup();
    const { container, onRequestCode, onSkip } = setup();
    expect(screen.getByRole('heading', { name: 'Liên kết với tài khoản MND Market của bạn' })).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(onSkip).toHaveBeenCalledOnce();
    expect(onRequestCode).not.toHaveBeenCalled();
  });

  it('resend waits 60 seconds, then asks again and resets the attempts', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { advance, onRequestCode } = setup();
    await user.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }));
    const resend = await screen.findByRole('button', { name: /^Gửi lại mã sau 60 giây$/ });
    expect(resend.disabled).toBe(true);
    advance(61_000);
    await act(async () => vi.advanceTimersByTime(1100));
    const ready = await screen.findByRole('button', { name: 'Gửi lại mã' });
    expect(ready.disabled).toBe(false);
    await user.click(ready);
    expect(onRequestCode).toHaveBeenCalledTimes(2);
  });

  it('after 5 minutes the code has expired: the field is off and only a new code is offered', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { advance } = setup();
    await user.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }));
    await screen.findByLabelText('Mã xác nhận');
    advance(5 * 60 * 1000 + 1000);
    await act(async () => vi.advanceTimersByTime(1100));
    expect(await screen.findByText('Mã đã hết hạn. Vui lòng gửi mã mới.')).toBeTruthy();
    expect(screen.getByLabelText('Mã xác nhận').disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Xác nhận' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Gửi lại mã' }).disabled).toBe(false);
  });

  it('a short code is not sent', async () => {
    const user = userEvent.setup();
    const { onComplete } = setup();
    await user.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }));
    await user.type(await screen.findByLabelText('Mã xác nhận'), '12ab34');
    expect(screen.getByLabelText('Mã xác nhận').value).toBe('1234');
    expect(screen.getByRole('button', { name: 'Xác nhận' }).disabled).toBe(true);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it.each([
    ['too-many', /đợi một lúc/],
    ['service-unavailable', /Chưa gửi được mã/],
    ['phone-invalid', /Mã xác nhận của Zalo đã hết hạn/],
    ['no-holder', /không còn gắn với tài khoản nào/],
    ['target-linked', /đã liên kết với một tài khoản Zalo khác/],
    ['phone-changed', /đã thay đổi/],
    ['disabled', /chưa sẵn sàng/],
  ])('request refused with %s: its own message, and the Zalo session is stated as kept', async (problem, text) => {
    const user = userEvent.setup();
    const { container } = setup({ onRequestCode: vi.fn(async () => ({ ok: false, problem })) });
    await user.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(text);
    expect(alert.textContent).toMatch('Bạn vẫn đăng nhập bằng Zalo.');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('linked but not signed in again: says so and retries the sign-in', async () => {
    const user = userEvent.setup();
    const onSignInAgain = vi.fn().mockResolvedValueOnce({ ok: false, problem: 'verification-required' }).mockResolvedValueOnce({ ok: true });
    const { container, onDone } = setup({ onComplete: vi.fn(async () => ({ ok: true, signedIn: false, signInProblem: 'verification-required' })), onSignInAgain });
    await user.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }));
    await user.type(await screen.findByLabelText('Mã xác nhận'), '123456');
    await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByRole('heading', { name: 'Đã liên kết tài khoản' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/đồng ý chia sẻ số điện thoại/);
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Đăng nhập lại' }));
    expect(await screen.findByText(/đồng ý chia sẻ số điện thoại/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Đăng nhập lại' }));
    expect(onDone).toHaveBeenCalledOnce();
  });
});
