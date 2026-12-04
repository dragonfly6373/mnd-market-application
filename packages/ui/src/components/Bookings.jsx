// The buyer's bookings (Storefront SAD §4 J11, ADR-017 D8, D12; E05-T05; ADR-023 D4, D5, D6, D7). Presentational: the app passes
// the bookings read by shared-logic (`useMyBookings`) and renders the router link to the order itself. "Hủy lịch" and "Đổi giờ"
// sit under the row (never inside the order link) and appear only when the backend's offer on the row allows them (backend ADR-082);
// the waitlist section and the reminder preferences are separate components below.
import { BOOKING_POLICY, BookingStatus, WaitlistStatus, bookingStatusLabel, cancelPolicyText, formatClockLeft, formatMarketClock, formatMarketDateTime, formatVnd, isOfferLive, remainingMs, isTicketLive, isUpcomingBooking, isWaitlistOpened, leadTimeText, MARKET_TIME_ZONE, offerReasonText, REFUND_AMOUNT_NOTE, refundStateText, waitlistStatusLabel } from '@mnd-market/shared-logic';
import { useId, useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { Icon, Spinner } from './Icon.jsx';
import { QrCode } from './Payment.jsx';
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
const stampFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hourCycle: 'h23', timeZone: MARKET_TIME_ZONE });
/** "08:00, 10/12": an instant for a cutoff line. */
export const stampText = (iso) => stampFormat.format(new Date(iso));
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
export function BookingList({ bookings, isLoading, error, onRetry, hasMore, isLoadingMore, onLoadMore, renderOrderLink, emptyAction, now, onCancel = null, onReschedule = null }) {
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
            return (
              <li key={booking.instanceId}>
                {booking.orderId ? renderOrderLink(booking, content) : <div className="order-row">{content}</div>}
                <BookingActions booking={booking} now={clock} onCancel={onCancel} onReschedule={onReschedule} />
                <BookingTicket booking={booking} now={clock} />
              </li>
            );
          })}
        </ul>
      )}
      {error && <ErrorState error={error} onRetry={onRetry} />}
      {more}
    </div>
  );
}

/** Words that name one booking, for an accessible name that starts with the visible text. */
const nameOf = (booking) => `${booking.title ?? 'Đặt giờ'} ${dayText(booking.startsAt)} ${rangeText(booking)}`;

/**
 * The QR ticket of a confirmed booking (ADR-035 D8, store R47): "Xem vé" opens the code, dark on light like the payment QR, with the slot time
 * and the party size. Shown only while the row carries a `ticket` whose slot has not ended; nothing otherwise (a canceled, checked-in or
 * past booking has none). The token is drawn, never printed as text, and lives in the query cache only. The staff scan is in the admin app.
 */
function BookingTicket({ booking, now }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (booking.status !== BookingStatus.CONFIRMED || !isTicketLive(booking.ticket, now)) return null;
  return (
    <div className="booking-ticket">
      <button type="button" className="button button--secondary" aria-expanded={open} aria-controls={panelId} aria-label={`${open ? 'Ẩn vé' : 'Xem vé'} ${nameOf(booking)}`} onClick={() => setOpen((value) => !value)}>
        <Icon name="qrcode" />
        {open ? 'Ẩn vé' : 'Xem vé'}
      </button>
      <div id={panelId} hidden={!open}>
        {open && (
          <div className="booking-ticket__panel">
            <QrCode payload={booking.ticket.token} label={`Mã QR vé vào cửa, ${booking.quantity} chỗ, ${dayText(booking.startsAt)} ${rangeText(booking)}`} />
            <p className="booking-actions__note">
              {dayText(booking.startsAt)}, {rangeText(booking)} · {booking.quantity} chỗ
            </p>
            <p className="booking-actions__note">Đưa mã này cho gian hàng khi bạn đến. Vé dùng được đến {formatMarketDateTime(booking.ticket.expiresAt)}.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * What the buyer can do with one booking (ADR-023 D4, D5): cancel and reschedule when the row's offer allows it, the
 * reason in words when it does not, and for a canceled booking who canceled and what happens to the money.
 */
function BookingActions({ booking, now, onCancel, onReschedule }) {
  if (booking.status === BookingStatus.CANCELED) {
    const refund = refundStateText(booking.refund);
    if (!refund && booking.canceledBy !== 'customer') return null;
    return (
      <div className="booking-actions">
        {booking.canceledBy === 'customer' && <p className="booking-actions__note">Bạn đã hủy lịch này.</p>}
        {refund && (
          <p className="booking-actions__note">
            {refund}
            {booking.refund.amount !== null && booking.refund.state !== 'none' ? `: ${formatVnd(booking.refund.amount)}. ${REFUND_AMOUNT_NOTE}` : ''}
          </p>
        )}
      </div>
    );
  }
  if (booking.status !== BookingStatus.CONFIRMED || !isUpcomingBooking(booking, now)) return null;
  const { cancel, reschedule } = booking;
  const cancelNote = cancel && !cancel.allowed ? offerReasonText(cancel.reason, { cutoffText: cancel.cutoffAt ? stampText(cancel.cutoffAt) : null, action: 'hủy' }) : null;
  const rescheduleNote = reschedule && !reschedule.allowed && reschedule.reason !== 'cutoffPassed' ? offerReasonText(reschedule.reason, { action: 'đổi giờ' }) : null;
  const canCancel = Boolean(onCancel && cancel?.allowed);
  const canMove = Boolean(onReschedule && reschedule?.allowed);
  if (!canCancel && !canMove && !cancelNote && !rescheduleNote) return null;
  return (
    <div className="booking-actions">
      {(canCancel || canMove) && (
        <div className="booking-actions__buttons">
          {canMove && (
            <button type="button" className="button button--secondary" aria-label={`Đổi giờ ${nameOf(booking)}`} onClick={() => onReschedule(booking)}>
              Đổi giờ
            </button>
          )}
          {canCancel && (
            <button type="button" className="button button--secondary" aria-label={`Hủy lịch ${nameOf(booking)}`} onClick={() => onCancel(booking)}>
              Hủy lịch
            </button>
          )}
        </div>
      )}
      {canMove && reschedule.changesLeft !== null && <p className="booking-actions__note">Còn {reschedule.changesLeft} lượt đổi giờ.</p>}
      {(cancelNote || rescheduleNote) && <p className="booking-actions__note">{[cancelNote, rescheduleNote].filter(Boolean).join(' ')}</p>}
    </div>
  );
}

/**
 * The buyer's waitlist entries (ADR-023 D6, ADR-035 D6): "Đang chờ chỗ" with the position, "Có chỗ rồi" once a place opened (first to book wins, notify
 * only), and, when the store holds the place for the first in line (store R46), `OFFERED`: "Có chỗ giữ cho bạn đến HH:mm" with the time left and the app's
 * book action (`renderOfferAction`), until `holdExpiresAt`. `lapsed` offers (`EXPIRED`, or past their hold) read as expired and offer no action.
 * `now` is the app's ticking clock (shared-logic `useNow`; the UI package imports no hooks). `renderStallLink(entry, content)` links an opened entry to its stall.
 * @param {{ entries: object[], lapsed?: object[], now?: number, onLeave: (entry: object) => void, busyId?: string|null,
 *   renderStallLink?: Function, renderOfferAction?: ((entry: object) => import('react').ReactNode)|null }} props
 */
export function WaitlistSection({ entries, lapsed = [], now = null, onLeave, busyId = null, renderStallLink = null, renderOfferAction = null }) {
  const headingId = useId();
  const [mounted] = useState(() => Date.now());
  const clock = now ?? mounted;
  if (!entries.length && !lapsed.length) return null;
  return (
    <section className="waitlist" aria-labelledby={headingId}>
      <h2 id={headingId} className="waitlist__title">
        Đang chờ chỗ
      </h2>
      <ul className="waitlist__items" aria-label="Giờ đang chờ">
        {entries.map((entry) => {
          const offered = entry.status === WaitlistStatus.OFFERED && isOfferLive(entry, clock);
          const opened = isWaitlistOpened(entry) && !offered;
          const name = `${entry.title ?? 'Đặt giờ'} ${dayText(entry.startsAt)} ${rangeText(entry)}`;
          return (
            <li key={entry.id} className="waitlist__item">
              <span className="order-row__title">{entry.title ?? 'Đặt giờ'}</span>
              <span className="order-row__stall">{dayText(entry.startsAt)}</span>
              <span className="order-row__time">
                {rangeText(entry)} · {entry.quantity} chỗ
              </span>
              {offered ? (
                <>
                  <span className="booking-actions__note" data-testid="waitlist-offer">
                    Có chỗ giữ cho bạn đến {formatMarketClock(entry.holdExpiresAt)}, còn {formatClockLeft(remainingMs(entry.holdExpiresAt, clock))}
                  </span>
                  {renderOfferAction?.(entry)}
                </>
              ) : (
                <span className="booking-actions__note">
                  {waitlistStatusLabel(entry.status)}
                  {!opened && entry.position ? ` · Số ${entry.position} trong hàng chờ` : ''}
                </span>
              )}
              {opened && (
                <span className="booking-actions__note">
                  Đặt ngay trước khi có người khác đặt.{' '}
                  {renderStallLink?.(entry, 'Mở gian hàng để đặt')}
                </span>
              )}
              <button type="button" className="button button--secondary" aria-label={`Bỏ chờ ${name}`} disabled={busyId === entry.id} onClick={() => onLeave(entry)}>
                {busyId === entry.id ? 'Đang bỏ…' : 'Bỏ chờ'}
              </button>
            </li>
          );
        })}
        {lapsed.map((entry) => (
          <li key={entry.id} className="waitlist__item">
            <span className="order-row__title">{entry.title ?? 'Đặt giờ'}</span>
            <span className="order-row__stall">{dayText(entry.startsAt)}</span>
            <span className="order-row__time">
              {rangeText(entry)} · {entry.quantity} chỗ
            </span>
            <span className="booking-actions__note" data-testid="waitlist-expired">
              {waitlistStatusLabel(WaitlistStatus.EXPIRED)}. Bạn có thể báo khi có chỗ lại ở trang gian hàng.
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Reminder preferences (ADR-023 D7): a switch and one lead time. `usable` is false when this app can deliver none of the backend's
 * channels (the Mini App: Zalo ZNS is not live), which only explains. Every change is saved at once through `onChange`.
 * @param {{ preferences: object|null, usable: boolean, busy?: boolean, problem?: string|null, onChange: (next: { enabled: boolean, leadMinutes: number[] }) => void, isLoading?: boolean }} props
 */
export function ReminderPreferences({ preferences, usable, busy = false, problem = null, onChange, isLoading = false }) {
  const ids = useId();
  if (isLoading) return null;
  if (!preferences) return null;
  const lead = preferences.leadMinutes[0] ?? preferences.allowedLeadMinutes[0] ?? null;
  return (
    <section className="reminders" aria-labelledby={`${ids}-title`}>
      <h2 id={`${ids}-title`} className="waitlist__title">
        Nhắc lịch
      </h2>
      {!usable ? (
        <p className="booking-actions__note">Nhắc lịch qua ứng dụng này sẽ có sau. Bạn vẫn xem được lịch ở đây.</p>
      ) : (
        <>
          <label className="push-settings__choice">
            <input type="checkbox" checked={preferences.enabled} disabled={busy} onChange={(event) => onChange({ enabled: event.target.checked, leadMinutes: lead ? [lead] : [] })} />
            <span>Nhắc tôi trước giờ hẹn</span>
          </label>
          {preferences.enabled && (
            <fieldset className="reminders__lead" disabled={busy}>
              <legend>Nhắc trước</legend>
              {preferences.allowedLeadMinutes.map((minutes) => (
                <label key={minutes} className="push-settings__choice">
                  <input type="radio" name={`${ids}-lead`} checked={lead === minutes} onChange={() => onChange({ enabled: true, leadMinutes: [minutes] })} />
                  <span>{leadTimeText(minutes)}</span>
                </label>
              ))}
            </fieldset>
          )}
          <p className="booking-actions__note">Lời nhắc chỉ cho biết giờ hẹn và nơi xem lịch, không kèm thông tin cá nhân.</p>
        </>
      )}
      {problem && (
        <p className="push-settings__error" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}

/**
 * The cancel confirmation (ADR-023 D4): which booking, the policy in words (the backend's cutoff when the row carries it, else
 * the policy module's lead, and the refund line), with "Giữ lịch" as the safe action.
 * @param {{ booking: object|null, onConfirm: () => void, onCancel: () => void }} props
 */
export function BookingCancelDialog({ booking, onConfirm, onCancel }) {
  return (
    <ConfirmDialog
      open={Boolean(booking)}
      title="Hủy lịch này?"
      description={
        booking && (
          <>
            <span className="booking-actions__note">
              {booking.title ?? 'Đặt giờ'} · {dayText(booking.startsAt)} · {rangeText(booking)}
            </span>
            <span className="booking-actions__note">{cancelPolicyText({ cutoffText: booking.cancel?.cutoffAt ? stampText(booking.cancel.cutoffAt) : null }, BOOKING_POLICY)}</span>
          </>
        )
      }
      confirmLabel="Hủy lịch"
      cancelLabel="Giữ lịch"
      destructive
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
