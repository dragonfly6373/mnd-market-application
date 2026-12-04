import { MARKET_TIME_ZONE } from './time-slot.js';

// Money display (ADR-001 §5.4). VND has no minor unit, so amounts are whole numbers. Backend amounts
// may arrive as strings; they are formatted exactly, never through floating point.

const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const WHOLE_NUMBER = /^-?\d+$/;

/**
 * Formats a VND amount, e.g. `35000` or `"35000"` → `35.000 ₫` (with a non-breaking space).
 * Returns '' for null, undefined, or ''. Throws for anything that is not a whole number.
 */
export function formatVnd(amount) {
  if (amount === null || amount === undefined || amount === '') return '';
  if (typeof amount === 'bigint') return vnd.format(amount);
  if (typeof amount === 'number' && Number.isSafeInteger(amount)) return vnd.format(amount);
  if (typeof amount === 'string' && WHOLE_NUMBER.test(amount.trim())) return vnd.format(amount.trim());
  throw new TypeError(`Not a whole VND amount: ${String(amount)}`);
}

const kilometres = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

/**
 * A distance in metres for display: under 1 km in whole metres (`350 m`), otherwise in kilometres with
 * one decimal (`1,2 km`). Returns '' for anything that is not a finite, non-negative number.
 */
export function formatDistance(metres) {
  if (typeof metres !== 'number' || !Number.isFinite(metres) || metres < 0) return '';
  if (metres < 1000) return `${Math.round(metres)} m`;
  return `${kilometres.format(metres / 1000)} km`;
}

const marketTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: MARKET_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * An instant (ISO 8601 string) as market time, `HH:mm dd/MM/yyyy` (Asia/Ho_Chi_Minh), e.g.
 * `2026-11-23T05:30:00Z` → `12:30 23/11/2026`. Returns '' for anything that is not a valid instant.
 */
export function formatMarketDateTime(instant) {
  const time = typeof instant === 'string' ? Date.parse(instant) : NaN;
  if (!Number.isFinite(time)) return '';
  const part = Object.fromEntries(marketTime.formatToParts(time).map(({ type, value }) => [type, value]));
  return `${part.hour}:${part.minute} ${part.day}/${part.month}/${part.year}`;
}

const marketClock = new Intl.DateTimeFormat('en-GB', { timeZone: MARKET_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** An instant (ISO 8601 string) as the market-time clock `HH:mm` (Asia/Ho_Chi_Minh); '' for anything that is not a valid instant. */
export function formatMarketClock(instant) {
  const time = typeof instant === 'string' ? Date.parse(instant) : NaN;
  return Number.isFinite(time) ? marketClock.format(time) : '';
}

/** Case-, space- and accent-folded text for comparing names (`đ` → `d`). */
const foldName = (value) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * The variant title to show under a dish on a cart or order line, or '' when there is none or it only repeats the
 * dish name. The backend always sends a variant title the merchant typed, even for a dish's only variant (backend
 * ADR-067 D4); a repeat is hidden (user decision 2026-12-01, E02-T08).
 */
export function variantOption(dishTitle, variantTitle) {
  const option = typeof variantTitle === 'string' ? variantTitle.trim() : '';
  if (!option) return '';
  return typeof dishTitle === 'string' && foldName(option) === foldName(dishTitle) ? '' : option;
}
