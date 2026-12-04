import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { BookingCancelDialog, BookingList, ReminderPreferences, WaitlistSection } from './Bookings.jsx';
import { SlotPicker } from './SlotPicker.jsx';

// ADR-023: the actions under a booking row, the cancel dialog, the waitlist and the reminder preferences (backend ADR-082).
const NOW = new Date('2026-11-23T05:30:00Z').getTime();
const offer = (over) => ({ allowed: true, reason: null, cutoffAt: '2026-11-25T08:00:00Z', changesLeft: 1, ...over });
const row = (over) => ({ instanceId: 'b1', orderId: 'o1', slotId: 's1', resourceId: 'r1', startsAt: '2026-11-25T10:00:00Z', endsAt: '2026-11-25T11:00:00Z', quantity: 2, status: 'CONFIRMED', title: 'Sân cầu lông', cancel: offer(), reschedule: offer(), refund: null, canceledBy: null, ...over });
const link = (booking, content) => <a href={`/orders/${booking.orderId}`} className="order-row">{content}</a>;
const items = () => within(screen.getByRole('list', { name: 'Lịch đặt' })).getAllByRole('listitem');

describe('actions under a booking', () => {
  it('shows "Đổi giờ" and "Hủy lịch" outside the order link, named from their visible text, and passes the booking', async () => {
    const onCancel = vi.fn();
    const onReschedule = vi.fn();
    const user = userEvent.setup();
    const { container } = render(<BookingList bookings={[row()]} renderOrderLink={link} now={NOW} onCancel={onCancel} onReschedule={onReschedule} />);
    const [item] = items();
    const cancel = within(item).getByRole('button', { name: /^Hủy lịch Sân cầu lông/ });
    expect(cancel.closest('a')).toBeNull();
    expect(cancel.textContent).toBe('Hủy lịch');
    expect(within(item).getByRole('button', { name: /^Đổi giờ Sân cầu lông/ }).textContent).toBe('Đổi giờ');
    expect(item.textContent).toContain('Còn 1 lượt đổi giờ.');
    expect(await axeViolations(container)).toEqual([]);
    await user.click(cancel);
    expect(onCancel).toHaveBeenCalledWith(expect.objectContaining({ instanceId: 'b1' }));
    await user.click(within(item).getByRole('button', { name: /^Đổi giờ / }));
    expect(onReschedule).toHaveBeenCalledTimes(1);
  });

  it('says why an action is gone, and shows nothing without an offer or without handlers', () => {
    const { rerender } = render(<BookingList bookings={[row({ cancel: offer({ allowed: false, reason: 'cutoffPassed', cutoffAt: '2026-11-25T08:00:00Z' }), reschedule: offer({ allowed: false, reason: 'limitReached', changesLeft: 0 }) })]} renderOrderLink={link} now={NOW} onCancel={() => {}} onReschedule={() => {}} />);
    expect(screen.queryByRole('button', { name: /Hủy lịch|Đổi giờ/ })).toBeNull();
    expect(items()[0].textContent).toContain('Đã quá hạn hủy lúc 25/11, 15:00. Đã hết lượt đổi giờ.');
    rerender(<BookingList bookings={[row({ cancel: null, reschedule: null })]} renderOrderLink={link} now={NOW} onCancel={() => {}} onReschedule={() => {}} />);
    expect(screen.queryByRole('button', { name: /Hủy lịch|Đổi giờ/ })).toBeNull();
    rerender(<BookingList bookings={[row()]} renderOrderLink={link} now={NOW} />);
    expect(screen.queryByRole('button', { name: /Hủy lịch|Đổi giờ/ })).toBeNull();
  });

  it('shows who canceled and the refund state on a canceled booking, and no action', async () => {
    render(<BookingList bookings={[row({ status: 'CANCELED', canceledBy: 'customer', refund: { state: 'pending', amount: 300000 }, cancel: offer({ allowed: false, reason: 'notCancelable' }) })]} renderOrderLink={link} now={NOW} onCancel={() => {}} onReschedule={() => {}} />);
    // The default filter is "Sắp tới": a canceled booking is under "Đã qua".
    await userEvent.click(screen.getByRole('button', { name: 'Đã qua' }));
    expect(screen.queryByRole('button', { name: /Hủy lịch|Đổi giờ/ })).toBeNull();
    expect(items()[0].textContent).toMatch(/Bạn đã hủy lịch này\.Chờ gian hàng hoàn tiền: .*300\.000/);
  });
});

describe('BookingCancelDialog', () => {
  it('states the booking and the policy, with "Giữ lịch" as the safe action', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(<BookingCancelDialog booking={row()} onConfirm={onConfirm} onCancel={onCancel} />);
    const dialog = screen.getByRole('dialog', { name: 'Hủy lịch này?' });
    expect(dialog.textContent).toContain('Bạn có thể hủy đến 25/11, 15:00.');
    expect(dialog.textContent).toContain('Gian hàng sẽ hoàn tiền cho bạn');
    await user.click(within(dialog).getByRole('button', { name: 'Giữ lịch' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('is closed without a booking', () => {
    render(<BookingCancelDialog booking={null} onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('WaitlistSection', () => {
  const entry = (over) => ({ id: 'w1', slotId: 's2', startsAt: '2026-11-25T10:00:00Z', endsAt: '2026-11-25T11:00:00Z', quantity: 1, status: 'WAITING', position: 2, title: 'Sân cầu lông', stallId: 'stl_1', ...over });

  it('lists the waiting entry with its position and "Bỏ chờ"; an opened entry says a place opened, with a link', async () => {
    const onLeave = vi.fn();
    const user = userEvent.setup();
    const link2 = (e, label) => <a href={`/stalls/${e.stallId}`}>{label}</a>;
    const { container, rerender } = render(<WaitlistSection entries={[entry()]} onLeave={onLeave} renderStallLink={link2} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Đang chờ chỗ' })).toBeTruthy();
    expect(container.textContent).toContain('Số 2 trong hàng chờ');
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: /^Bỏ chờ Sân cầu lông/ }));
    expect(onLeave).toHaveBeenCalledWith(expect.objectContaining({ id: 'w1' }));
    rerender(<WaitlistSection entries={[entry({ status: 'NOTIFIED' })]} onLeave={onLeave} renderStallLink={link2} />);
    expect(container.textContent).toContain('Có chỗ rồi');
    expect(container.textContent).toContain('Đặt ngay trước khi có người khác đặt.');
    expect(screen.getByRole('link', { name: 'Mở gian hàng để đặt' }).getAttribute('href')).toBe('/stalls/stl_1');
  });

  it('renders nothing without entries', () => {
    const { container } = render(<WaitlistSection entries={[]} onLeave={() => {}} />);
    expect(container.textContent).toBe('');
  });
});

describe('ReminderPreferences', () => {
  const prefs = (over) => ({ enabled: false, leadMinutes: [120], allowedLeadMinutes: [30, 120, 1440], channels: ['WEB_PUSH'], availableChannels: ['WEB_PUSH'], ...over });

  it('switches on with the current lead and changes the lead, naming each choice by its visible text', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { container, rerender } = render(<ReminderPreferences preferences={prefs()} usable onChange={onChange} />);
    await user.click(screen.getByRole('checkbox', { name: 'Nhắc tôi trước giờ hẹn' }));
    expect(onChange).toHaveBeenLastCalledWith({ enabled: true, leadMinutes: [120] });
    rerender(<ReminderPreferences preferences={prefs({ enabled: true })} usable onChange={onChange} />);
    expect(screen.getByRole('radio', { name: '2 giờ' }).checked).toBe(true);
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('radio', { name: '1 ngày' }));
    expect(onChange).toHaveBeenLastCalledWith({ enabled: true, leadMinutes: [1440] });
  });

  it('only explains when this app can deliver no channel, and shows a save problem', () => {
    const { rerender } = render(<ReminderPreferences preferences={prefs()} usable={false} onChange={() => {}} />);
    expect(screen.getByText('Nhắc lịch qua ứng dụng này sẽ có sau. Bạn vẫn xem được lịch ở đây.')).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    rerender(<ReminderPreferences preferences={prefs()} usable problem="Chưa thực hiện được. Vui lòng thử lại." onChange={() => {}} />);
    expect(screen.getByRole('alert').textContent).toContain('Chưa thực hiện được');
  });
});

describe('SlotPicker additions', () => {
  const slots = [
    { slotId: 'a', startsAt: '2026-11-25T03:00:00Z', endsAt: '2026-11-25T04:00:00Z', remaining: 3, minParticipants: null, price: null },
    { slotId: 'b', startsAt: '2026-11-25T04:00:00Z', endsAt: '2026-11-25T05:00:00Z', remaining: 0, minParticipants: null, price: null },
    { slotId: 'c', startsAt: '2026-11-25T05:00:00Z', endsAt: '2026-11-25T06:00:00Z', remaining: 1, minParticipants: null, price: null },
  ];
  const useSlots = () => ({ data: slots, isLoading: false, error: null, refetch: () => {} });

  it('reschedules with a fixed quantity: its own words, no stepper, the current slot and slots too small left out', async () => {
    const onConfirm = vi.fn();
    render(<SlotPicker dish="Sân cầu lông" useSlots={useSlots} signedIn title="Đổi giờ" confirmLabel="Đổi sang giờ này" fixedQuantity={2} excludeSlotId="a" onConfirm={onConfirm} onCancel={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Đổi giờ' });
    expect(within(dialog).queryByRole('radio', { name: /10:00–11:00/ })).toBeNull();
    expect(within(dialog).getByRole('radio', { name: /12:00–13:00, còn 1 chỗ/ }).disabled).toBe(true);
    expect(within(dialog).queryByRole('button', { name: 'Tăng số lượng' })).toBeNull();
    expect(within(dialog).getByRole('radio', { name: /11:00–12:00, hết chỗ/ }).disabled).toBe(true);
    expect(within(dialog).getByRole('button', { name: 'Đổi sang giờ này' }).disabled).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('offers "Báo khi có chỗ" on a full slot only to a signed-in buyer, and shows "Đang chờ chỗ" after joining', async () => {
    const onWaitlist = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<SlotPicker dish="Sân" useSlots={useSlots} signedIn onWaitlist={onWaitlist} onConfirm={() => {}} onCancel={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Báo khi có chỗ 11:00–12:00' }));
    expect(onWaitlist).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Tăng số người' }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận chờ chỗ 11:00–12:00' }));
    expect(onWaitlist).toHaveBeenCalledWith(expect.objectContaining({ slotId: 'b' }), 2);
    expect(screen.getByRole('group', { name: 'Số người chờ chỗ 11:00–12:00' })).toBeTruthy();
    rerender(<SlotPicker dish="Sân" useSlots={useSlots} signedIn onWaitlist={onWaitlist} waitlisted={new Set(['b'])} onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.getByText('Đang chờ chỗ')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Báo khi có chỗ/ })).toBeNull();
    rerender(<SlotPicker dish="Sân" useSlots={useSlots} signedIn={false} onWaitlist={onWaitlist} signIn={<span>vào</span>} onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.queryByRole('button', { name: /^Báo khi có chỗ/ })).toBeNull();
  });
});

// E13-T06 (ADR-035 D6; store R46): the place held for the first in line.
describe('WaitlistSection offer', () => {
  const NOW = Date.parse('2026-12-04T08:00:00Z');
  const entry = (over) => ({ id: 'w1', slotId: 's2', startsAt: '2026-12-05T10:00:00Z', endsAt: '2026-12-05T11:00:00Z', quantity: 2, status: 'OFFERED', position: null, holdExpiresAt: '2026-12-04T08:14:30Z', title: 'Sân cầu lông', storeId: 'st_1', ...over });

  it('shows the hold end and the time left with the app\'s book action, and keeps "Bỏ chờ"', async () => {
    const user = userEvent.setup();
    const onLeave = vi.fn();
    const { container } = render(<WaitlistSection entries={[entry()]} now={NOW} onLeave={onLeave} renderOfferAction={() => <button type="button">Đặt ngay</button>} />);
    expect(screen.getByTestId('waitlist-offer').textContent).toBe('Có chỗ giữ cho bạn đến 15:14, còn 14:30');
    expect(screen.getByRole('button', { name: 'Đặt ngay' })).toBeTruthy();
    expect(container.textContent).not.toContain('Số ');
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: /^Bỏ chờ Sân cầu lông/ }));
    expect(onLeave).toHaveBeenCalledWith(expect.objectContaining({ id: 'w1' }));
  });

  it('reads as expired, with no book action, once the hold ran out', () => {
    const renderOfferAction = vi.fn(() => <button type="button">Đặt ngay</button>);
    render(<WaitlistSection entries={[]} lapsed={[entry({ status: 'EXPIRED' })]} now={NOW} onLeave={() => {}} renderOfferAction={renderOfferAction} />);
    expect(screen.getByTestId('waitlist-expired').textContent).toBe('Đã hết hạn giữ chỗ. Bạn có thể báo khi có chỗ lại ở trang gian hàng.');
    expect(screen.queryByRole('button', { name: 'Đặt ngay' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Bỏ chờ/ })).toBeNull();
    expect(renderOfferAction).not.toHaveBeenCalled();
  });

  it('treats an OFFERED entry past its hold as no live offer (the book action is not rendered)', () => {
    const renderOfferAction = vi.fn(() => null);
    render(<WaitlistSection entries={[entry({ holdExpiresAt: '2026-12-04T07:59:00Z' })]} now={NOW} onLeave={() => {}} renderOfferAction={renderOfferAction} />);
    expect(screen.queryByTestId('waitlist-offer')).toBeNull();
    expect(renderOfferAction).not.toHaveBeenCalled();
  });
});
