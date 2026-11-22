// Market time (ADR-001 D11, §5.3; Storefront SAD §5.3). Listings are filtered by the backend with
// `at=HH:mm` in Asia/Ho_Chi_Minh; the slot only picks the home heading. Both use the market's zone,
// whatever zone the device is set to.

export const MARKET_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: MARKET_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const SLOTS = Object.freeze([
  Object.freeze({ code: 'MORNING', from: 5 * 60, to: 10 * 60, label: 'Bữa sáng và cà phê', icon: 'coffee-outline' }),
  Object.freeze({ code: 'LUNCH', from: 10 * 60, to: 14 * 60, label: 'Bữa trưa', icon: 'food-fork-drink' }),
  Object.freeze({ code: 'AFTERNOON_EVENING', from: 14 * 60, to: 20 * 60, label: 'Ăn vặt và bữa tối', icon: 'silverware-fork-knife' }),
]);
const NIGHT = Object.freeze({ code: 'NIGHT', label: 'Ăn khuya', icon: 'weather-night' });

export const TimeSlotCode = Object.freeze({
  MORNING: 'MORNING',
  LUNCH: 'LUNCH',
  AFTERNOON_EVENING: 'AFTERNOON_EVENING',
  NIGHT: 'NIGHT',
});

function marketClock(date) {
  const parts = Object.fromEntries(clock.formatToParts(date).map(({ type, value }) => [type, value]));
  return { hour: parts.hour, minute: parts.minute };
}

/** `HH:mm` in market time, for the listings `at` parameter. */
export function toMarketTime(date = new Date()) {
  const { hour, minute } = marketClock(date);
  return `${hour}:${minute}`;
}

/**
 * The market time slot for `date`: `{ code, label, icon }`. `icon` is an MDI name without the `mdi-`
 * prefix. Windows are [from, to): 05:00–10:00, 10:00–14:00, 14:00–20:00, and night otherwise.
 */
export function getTimeSlot(date = new Date()) {
  const { hour, minute } = marketClock(date);
  const minutes = Number(hour) * 60 + Number(minute);
  const slot = SLOTS.find(({ from, to }) => minutes >= from && minutes < to) ?? NIGHT;
  return { code: slot.code, label: slot.label, icon: slot.icon };
}
