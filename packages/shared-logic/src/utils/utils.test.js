import { describe, expect, it } from 'vitest';
import { formatDistance, formatMarketDateTime, formatVnd, variantOption } from './format.js';
import { TimeSlotCode, getTimeSlot, toMarketTime } from './time-slot.js';
import { formatClockLeft, formatDaysHoursLeft, remainingMs } from './countdown.js';

const NBSP = ' ';

describe('formatVnd', () => {
  it.each([
    [35000, `35.000${NBSP}₫`],
    ['70000', `70.000${NBSP}₫`],
    [' 1250000 ', `1.250.000${NBSP}₫`],
    [0, `0${NBSP}₫`],
    [12345678901234567890n, `12.345.678.901.234.567.890${NBSP}₫`],
    ['12345678901234567890', `12.345.678.901.234.567.890${NBSP}₫`],
  ])('%s → %s', (input, expected) => {
    expect(formatVnd(input)).toBe(expected);
  });

  it('returns an empty string for a missing amount', () => {
    expect(formatVnd(null)).toBe('');
    expect(formatVnd(undefined)).toBe('');
    expect(formatVnd('')).toBe('');
  });

  it.each([12.5, '12.5', 'abc', Number.NaN, Infinity, {}])('rejects %s', (input) => {
    expect(() => formatVnd(input)).toThrow(TypeError);
  });
});

// Market time is UTC+7 with no daylight saving, so a UTC instant pins the market clock exactly.
const at = (hhmm) => new Date(`2026-11-23T${hhmm}:00+07:00`);

describe('getTimeSlot', () => {
  it.each([
    ['04:59', TimeSlotCode.NIGHT],
    ['05:00', TimeSlotCode.MORNING],
    ['09:59', TimeSlotCode.MORNING],
    ['10:00', TimeSlotCode.LUNCH],
    ['13:59', TimeSlotCode.LUNCH],
    ['14:00', TimeSlotCode.AFTERNOON_EVENING],
    ['19:59', TimeSlotCode.AFTERNOON_EVENING],
    ['20:00', TimeSlotCode.NIGHT],
    ['23:59', TimeSlotCode.NIGHT],
    ['00:00', TimeSlotCode.NIGHT],
  ])('%s market time → %s', (hhmm, code) => {
    expect(getTimeSlot(at(hhmm)).code).toBe(code);
  });

  it('returns a Vietnamese label and an MDI icon name', () => {
    expect(getTimeSlot(at('07:30'))).toEqual({ code: 'MORNING', label: 'Bữa sáng và cà phê', icon: 'coffee-outline' });
  });

  it('uses market time whatever zone the instant is written in', () => {
    // 23:30 UTC on 22 Nov is 06:30 on 23 Nov in Ho Chi Minh City.
    expect(getTimeSlot(new Date('2026-11-22T23:30:00Z')).code).toBe(TimeSlotCode.MORNING);
    // 08:00 in New York (UTC-5) is 20:00 in Ho Chi Minh City.
    expect(getTimeSlot(new Date('2026-11-23T08:00:00-05:00')).code).toBe(TimeSlotCode.NIGHT);
  });
});

describe('toMarketTime', () => {
  it('formats HH:mm in market time with a 24-hour clock', () => {
    expect(toMarketTime(at('05:07'))).toBe('05:07');
    expect(toMarketTime(at('00:00'))).toBe('00:00');
    expect(toMarketTime(new Date('2026-11-23T13:45:00Z'))).toBe('20:45');
  });

  it('throws for an invalid date', () => {
    expect(() => toMarketTime(new Date('nope'))).toThrow(RangeError);
  });
});

describe('formatDistance', () => {
  it('shows metres under 1 km and kilometres with one decimal from 1 km', () => {
    expect(formatDistance(0)).toBe('0 m');
    expect(formatDistance(349.6)).toBe('350 m');
    expect(formatDistance(1000)).toBe('1 km');
    expect(formatDistance(1234)).toBe('1,2 km');
    for (const bad of [-1, NaN, Infinity, '12', null, undefined]) expect(formatDistance(bad)).toBe('');
  });
});

describe('formatMarketDateTime', () => {
  it('shows an instant as market time, whatever its offset', () => {
    expect(formatMarketDateTime('2026-11-23T05:30:00Z')).toBe('12:30 23/11/2026');
    expect(formatMarketDateTime('2026-11-23T23:05:00+07:00')).toBe('23:05 23/11/2026');
    expect(formatMarketDateTime('2026-11-23T17:30:00Z')).toBe('00:30 24/11/2026');
  });

  it('returns an empty string for anything that is not an instant', () => {
    for (const value of [null, undefined, '', 'yesterday', 1764000000000]) expect(formatMarketDateTime(value)).toBe('');
  });
});

describe('variantOption (backend ADR-067 D4; user decision 2026-12-01)', () => {
  it('shows a variant title that differs from the dish name', () => {
    expect(variantOption('Cơm tấm sườn bì chả', ' Phần đặc biệt ')).toBe('Phần đặc biệt');
    expect(variantOption('Cơm gà', 'Phần thường')).toBe('Phần thường');
  });

  it('hides one that only repeats the dish name, ignoring case, spaces and accents', () => {
    expect(variantOption('Cơm gà xối mỡ', 'Cơm gà xối mỡ')).toBe('');
    expect(variantOption('Cơm gà xối mỡ', '  com  GA xoi mo ')).toBe('');
    expect(variantOption('Đậu hũ', 'dau hu')).toBe('');
  });

  it('is empty without a variant title', () => {
    expect(variantOption('Cơm gà', null)).toBe('');
    expect(variantOption('Cơm gà', '   ')).toBe('');
    expect(variantOption(null, 'Phần thường')).toBe('Phần thường');
  });
});

describe('countdown (ADR-035 D3, D5, D6)', () => {
  const H = 3600 * 1000;
  it('reads the time left from an instant, never below 0, null when invalid', () => {
    expect(remainingMs('2026-12-12T00:00:00+07:00', Date.parse('2026-12-11T00:00:00+07:00'))).toBe(24 * H);
    expect(remainingMs('2026-12-12T00:00:00+07:00', Date.parse('2026-12-13T00:00:00+07:00'))).toBe(0);
    expect(remainingMs(null)).toBeNull();
    expect(remainingMs('soon')).toBeNull();
  });
  it('words days and hours, rounding the last day up to a whole hour', () => {
    expect(formatDaysHoursLeft(7 * 24 * H + 14 * H + 5)).toBe('7 ngày 14 giờ');
    expect(formatDaysHoursLeft(5 * 24 * H)).toBe('5 ngày');
    expect(formatDaysHoursLeft(24 * H - 1)).toBe('24 giờ');
    expect(formatDaysHoursLeft(8 * H + 1)).toBe('9 giờ');
    expect(formatDaysHoursLeft(H)).toBe('dưới 1 giờ');
    expect(formatDaysHoursLeft(30 * 1000)).toBe('dưới 1 giờ');
    expect(formatDaysHoursLeft(0)).toBe('');
  });
  it('words a short hold as a clock', () => {
    expect(formatClockLeft(14 * 60 * 1000 + 5000)).toBe('14:05');
    expect(formatClockLeft(1)).toBe('00:01');
    expect(formatClockLeft(H + 2 * 60 * 1000 + 3000)).toBe('1:02:03');
    expect(formatClockLeft(0)).toBe('');
  });
});
