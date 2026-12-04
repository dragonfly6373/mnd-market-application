// Countdowns to an instant the store sent (ADR-035 D3, D5, D6): the client formats the time left, it never decides a rule from it.
import { useEffect, useState } from 'react';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Milliseconds from `now` to an ISO instant, never below 0; null when the instant is missing or invalid. */
export function remainingMs(instant, now = Date.now()) {
  const end = typeof instant === 'string' ? Date.parse(instant) : NaN;
  if (!Number.isFinite(end)) return null;
  return Math.max(0, end - new Date(now).getTime());
}

/**
 * Days and hours left, for a window of days: "7 ngày 14 giờ", "5 ngày", "9 giờ" (rounded up to a whole hour), "dưới 1 giờ" under an hour.
 * '' when nothing is left.
 */
export function formatDaysHoursLeft(ms) {
  if (!(ms > 0)) return '';
  if (ms >= DAY) {
    const days = Math.floor(ms / DAY);
    const hours = Math.floor((ms % DAY) / HOUR);
    return hours > 0 ? `${days} ngày ${hours} giờ` : `${days} ngày`;
  }
  if (ms <= HOUR) return 'dưới 1 giờ';
  return `${Math.ceil(ms / HOUR)} giờ`;
}

/** A short hold left: "14:05" (minutes:seconds) under an hour, "1:02:03" above. '' when nothing is left. */
export function formatClockLeft(ms) {
  if (!(ms > 0)) return '';
  const total = Math.ceil(ms / SECOND);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const two = (n) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`;
}

/**
 * The clock, as a number of ms, ticking every `stepMs` while `instant` (the deadline) is still ahead, and once more at the deadline itself.
 * Stops ticking after the deadline; an invalid or missing deadline never ticks.
 */
export function useNow(instant, stepMs = MINUTE) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const left = remainingMs(instant);
    const refresh = setTimeout(() => setNow(Date.now()), 0);
    if (left === null || left <= 0) return () => clearTimeout(refresh);
    const tick = setInterval(() => setNow(Date.now()), stepMs);
    const atDeadline = setTimeout(() => {
      clearInterval(tick);
      setNow(Date.now());
    }, left);
    return () => {
      clearInterval(tick);
      clearTimeout(atDeadline);
      clearTimeout(refresh);
    };
  }, [instant, stepMs]);
  return now;
}
