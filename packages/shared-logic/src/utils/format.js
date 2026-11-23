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
