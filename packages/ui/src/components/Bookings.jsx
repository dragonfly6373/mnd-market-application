// The buyer's bookings (Storefront SAD §4 J11, ADR-017 D8, D12; E05-T05). Presentational: the app passes the bookings read
// by shared-logic (`useMyBookings`) and renders the router link to the order itself. No cancel or reschedule: the backend
// defers self-cancellation (backend ADR-043 D7).
import { BookingStatus, bookingStatusLabel, isUpcomingBooking, MARKET_TIME_ZONE } from '@mnd-market/shared-logic';
import { useState } from 'react';
import { Icon, Spinner } from './Icon.jsx';
import { EmptyState, ErrorState, LoadingState } from './states.jsx';

const TONES = {
  [BookingStatus.CONFIRMED]: 'ready',
  [BookingStatus.CHECKED_IN]: 'ready',
  [BookingStatus.COMPLETED]: 'done',
  [BookingStatus.NO_SHOW]: 'waiting',
  [BookingStatus.CANCELED]: 'canceled',
};

/** A booking's status in Vietnamese (an unknown status shows as it came). The colour only repeats the words. */
export function BookingStatusPill({ status }) {
  return <span className={`order-status order-status--${TONES[status] ?? 'active'}`}>{bookingStatusLabel(status)}</span>;
}

const dayFormat = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: MARKET_TIME_ZONE });
const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: MARKET_TIME_ZONE });
const dayText = (iso) => dayFormat.format(new Date(iso));
const rangeText = (booking) => `${timeFormat.format(new Date(booking.startsAt))}–${timeFormat.format(new Date(booking.endsAt))}`;

const FILTERS = [
  { id: 'upcoming', label: 'Sắp tới', empty: 'Bạn chưa có lịch sắp tới', emptyHint: 'Giờ bạn đặt sẽ hiện ở đây.' },
  { id: 'past', label: 'Đã qua', empty: 'Chưa có lịch đã qua', emptyHint: 'Lịch đã diễn ra hoặc đã hủy sẽ hiện ở đây.' },
];

/**
 * @param {object} props
 * @param {Array<{ instanceId: string, orderId: string|null, startsAt: string, endsAt: string, quantity: number,
 *   status: string, title: string|null }>} [props.bookings] undefined until the first page arrives
 * @param {(booking: object, content: import('react').ReactNode) => import('react').ReactNode} props.renderOrderLink
 *   wraps a row's content in a link to its order (only called for a booking with an `orderId`), with the class `order-row`
 * @param {number|Date} [props.now] the clock, for the filters
 */
export function BookingList({ bookings, isLoading, error, onRetry, hasMore, isLoadingMore, onLoadMore, renderOrderLink, emptyAction, now }) {
  const [filter, setFilter] = useState('upcoming');
  const [clock] = useState(() => now ?? Date.now());
  if (isLoading) return <LoadingState label="Đang tải lịch đặt…" />;
  if (error && !bookings?.length) return <ErrorState error={error} onRetry={onRetry} />;
  const current = FILTERS.find((f) => f.id === filter);
  const shown = (bookings ?? []).filter((b) => isUpcomingBooking(b, clock) === (filter === 'upcoming'));
  const chips = (
    <div className="booking-filters" role="group" aria-label="Lọc lịch đặt">
      {FILTERS.map((f) => (
        <button key={f.id} type="button" className={`button ${f.id === filter ? 'button--primary' : 'button--secondary'}`} aria-pressed={f.id === filter} onClick={() => setFilter(f.id)}>
          {f.label}
        </button>
      ))}
    </div>
  );
  const more = hasMore && !error && (
    <div className="order-list__more">
      <button type="button" className="button button--secondary" onClick={onLoadMore} disabled={isLoadingMore}>
        {isLoadingMore && <Spinner />}
        {isLoadingMore ? 'Đang tải…' : 'Xem thêm'}
      </button>
    </div>
  );
  if (!bookings?.length) return <EmptyState icon="calendar-blank-outline" title="Bạn chưa có lịch đặt nào" description="Giờ bạn đặt sẽ hiện ở đây." action={emptyAction} />;
  return (
    <div className="order-list">
      {chips}
      <p className="visually-hidden" role="status">
        {hasMore ? `Đang hiện ${shown.length} lịch, còn thêm` : `${shown.length} lịch`}
      </p>
      {shown.length === 0 ? (
        <EmptyState icon="calendar-blank-outline" title={current.empty} description={hasMore ? 'Bấm "Xem thêm" để tìm trong các lịch cũ hơn.' : current.emptyHint} action={emptyAction} />
      ) : (
        <ul className="order-list__items" aria-label="Lịch đặt">
          {shown.map((booking) => {
            const content = (
              <>
                <span className="order-row__main">
                  <span className="order-row__title">{booking.title ?? 'Đặt giờ'}</span>
                  <span className="order-row__stall">{dayText(booking.startsAt)}</span>
                  <span className="order-row__time">
                    {rangeText(booking)} · {booking.quantity} chỗ
                  </span>
                </span>
                <span className="order-row__side">
                  <BookingStatusPill status={booking.status} />
                </span>
                {booking.orderId && <Icon name="chevron-right" className="order-row__chevron" />}
              </>
            );
            return <li key={booking.instanceId}>{booking.orderId ? renderOrderLink(booking, content) : <div className="order-row">{content}</div>}</li>;
          })}
        </ul>
      )}
      {error && <ErrorState error={error} onRetry={onRetry} />}
      {more}
    </div>
  );
}
