import { ApiRequestError, ErrorKind } from '@mnd-market/shared-logic';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { SlotPicker, slotLabel } from './SlotPicker.jsx';

// E05-T02 (ADR-017 D3, D4, D9, D12) with slots as shared-logic's toAvailableSlots() returns them. Times are Z; the market zone is +07.
const price = (amount, markdown = false) => ({ amount, currencyCode: 'VND', markdown, discountBp: markdown ? 2000 : null });
const slot = (id, startsAt, over = {}) => ({ slotId: id, startsAt, endsAt: new Date(Date.parse(startsAt) + 3600000).toISOString(), remaining: 2, minParticipants: null, price: price(150000), ...over });
const SLOTS = [
  slot('s1', '2026-11-23T08:00:00Z', { remaining: 3 }), // 15:00
  slot('s2', '2026-11-23T09:00:00Z', { remaining: 0 }), // 16:00 full
  slot('s3', '2026-11-23T10:00:00Z', { minParticipants: 2, price: price(120000, true) }), // 17:00
  slot('s4', '2026-11-24T08:00:00Z', { price: null }), // next day 15:00
];
const ok = (data = SLOTS) => ({ data, isLoading: false, error: null, refetch: vi.fn() });
const props = (over = {}) => ({ dish: 'Sân cầu lông', variantTitle: '1 giờ', durationMinutes: 60, useSlots: () => ok(), signedIn: true, signIn: <a href="/sign-in">Đăng nhập để giữ chỗ</a>, onConfirm: vi.fn(), onCancel: vi.fn(), ...over });
const pick = (over) => render(<SlotPicker {...props(over)} />);
const confirm = () => screen.getByRole('button', { name: /Giữ chỗ|Đang giữ chỗ/ });
const failure = (status, reason) => new ApiRequestError({ kind: status === 404 ? ErrorKind.NOT_FOUND : status === 422 ? ErrorKind.UNPROCESSABLE : ErrorKind.VALIDATION, status, errors: reason ? [{ code: 'X', message: 'x', reason }] : [] });

describe('SlotPicker', () => {
  it('lists the first day as radios named by time, places and price, with day tabs and no choice made', async () => {
    const { container } = pick();
    expect(screen.getByRole('heading', { name: 'Chọn giờ' })).toBeTruthy();
    expect(screen.getByText('Sân cầu lông · 1 giờ · 60 phút')).toBeTruthy();
    const tabs = within(screen.getByRole('tablist', { name: 'Chọn ngày' })).getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    const radios = within(screen.getByRole('radiogroup')).getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('aria-label'))).toEqual(['15:00–16:00, còn 3 chỗ, 150.000\u00a0₫', '16:00–17:00, hết chỗ, 150.000\u00a0₫', '17:00–18:00, còn 2 chỗ, 120.000\u00a0₫']);
    expect(radios[1].disabled).toBe(true);
    expect(screen.getByText(/Cần tối thiểu 2 người/)).toBeTruthy();
    expect(screen.getByText(/120\.000\s₫ · Giá giảm/)).toBeTruthy();
    expect(confirm().disabled).toBe(true);
    expect(screen.queryByRole('group', { name: 'Số lượng' })).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('switches day with the tabs; a slot without a price shows none', async () => {
    const user = userEvent.setup();
    pick();
    await user.click(screen.getAllByRole('tab')[1]);
    const radios = within(screen.getByRole('radiogroup')).getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('aria-label'))).toEqual(['15:00–16:00, còn 2 chỗ']);
  });

  it('confirms the chosen slot with its quantity; the stepper stops at the places left', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    pick({ onConfirm });
    await user.click(screen.getByRole('radio', { name: /15:00–16:00/ }));
    const qty = screen.getByRole('group', { name: 'Số lượng' });
    expect(within(qty).getByRole('status').textContent).toBe('1');
    const more = within(qty).getByRole('button', { name: 'Tăng số lượng' });
    await user.click(more);
    await user.click(more);
    await user.click(more);
    expect(within(qty).getByRole('status').textContent).toBe('3');
    expect(more.disabled).toBe(true);
    await user.click(within(qty).getByRole('button', { name: 'Giảm số lượng' }));
    await user.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith({ slotId: 's1', quantity: 2 });
  });

  it('starts at the minimum number of people a slot needs', async () => {
    const user = userEvent.setup();
    pick();
    await user.click(screen.getByRole('radio', { name: /17:00–18:00/ }));
    expect(within(screen.getByRole('group', { name: 'Số lượng' })).getByRole('status').textContent).toBe('2');
  });

  it('asks a signed-out buyer to sign in, with the slots visible and no confirm button', () => {
    pick({ signedIn: false });
    expect(screen.getAllByRole('radio').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Giữ chỗ' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Đăng nhập để giữ chỗ' }).getAttribute('href')).toBe('/sign-in');
  });

  it('says so when no slot is left and widens the window once to 31 days', async () => {
    const user = userEvent.setup();
    const windows = [];
    pick({ useSlots: (days) => { windows.push(days); return ok([]); } });
    expect(screen.getByText('Không còn giờ trống trong khoảng này.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Xem ngày khác' }));
    expect(windows.at(0)).toBe(7);
    expect(windows.at(-1)).toBe(31);
    expect(screen.queryByRole('button', { name: 'Xem ngày khác' })).toBeNull();
  });

  it('words a region refusal by its reason: no slots, no retry', () => {
    pick({ useSlots: () => ({ data: undefined, isLoading: false, error: failure(422, 'regionNotServed'), refetch: vi.fn() }) });
    expect(screen.getByRole('alert').textContent).toContain('Dịch vụ này chưa phục vụ khu vực của bạn.');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Xem ngày khác' })).toBeNull();
  });

  it('words not found, and offers a retry on another failure', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    const { unmount } = pick({ useSlots: () => ({ data: undefined, isLoading: false, error: failure(404), refetch }) });
    expect(screen.getByRole('alert').textContent).toContain('Không tìm thấy lịch.');
    unmount();
    pick({ useSlots: () => ({ data: undefined, isLoading: false, error: new ApiRequestError({ kind: ErrorKind.SERVER, status: 500, errors: [] }), refetch }) });
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('shows the loading line, the refusal of the last add, and the busy state without a second confirm', () => {
    const { unmount } = pick({ useSlots: () => ({ data: undefined, isLoading: true, error: null, refetch: vi.fn() }) });
    expect(screen.getByRole('status').textContent).toContain('Đang tải giờ trống…');
    unmount();
    pick({ problem: 'Giờ này đã hết chỗ, vui lòng chọn giờ khác.', busy: true });
    expect(screen.getByRole('alert').textContent).toBe('Giờ này đã hết chỗ, vui lòng chọn giờ khác.');
    expect(confirm().disabled).toBe(true);
    expect(confirm().textContent).toBe('Đang giữ chỗ…');
  });

  it('disables the confirm button and says the list may be old while offline', async () => {
    const user = userEvent.setup();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    pick();
    expect(screen.getByText('Có thể đã cũ: bạn đang ngoại tuyến.')).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: /15:00–16:00/ }));
    expect(confirm().disabled).toBe(true);
    online.mockRestore();
  });

  it('closes on the button and on Escape, once each', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    pick({ onCancel });
    await user.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('words a slot in one place', () => {
    expect(slotLabel(SLOTS[0])).toBe('15:00–16:00, còn 3 chỗ, 150.000\u00a0₫');
  });
});
