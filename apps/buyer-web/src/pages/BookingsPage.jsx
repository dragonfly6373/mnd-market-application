// The buyer's bookings (Storefront SAD §4 J11, ADR-017 D8; E05-T05): newest slot first, "Xem thêm" for the next page, each
// row opening its order. Needs the buyer's session.
import { SessionStatus, isKnownBookingStatus, lifecycleProblemText, useBookingActions, useClusterStore, useLeaveWaitlist, useMyBookings, useNow, useReminderPreferences, useSessionStore, useWaitlist, useWaitlistOffer } from '@mnd-market/shared-logic';
import { BookingCancelDialog, BookingList, ReminderPreferences, SlotPicker, WaitlistSection } from '@mnd-market/ui';
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { HomeLink, SignInRequired, needsSignIn, orderPath } from './order-states.jsx';

const renderOrderLink = (booking, content) => (
  <Link to={orderPath(booking.orderId)} className="order-row">
    {content}
  </Link>
);

// The reminder channels this app can deliver (ADR-023 D7): Web Push on the web.
const SUPPORTED_REMINDER_CHANNELS = ['WEB_PUSH'];

// The built waitlist entry names no stall (R37 asks for it): without `stallId` the link leads home, where the buyer picks the stall.
const renderStallLink = (entry, label) => (entry.stallId ? <Link to={`/stalls/${encodeURIComponent(entry.stallId)}`}>{label}</Link> : <Link to="/">Về trang chủ để đặt</Link>);

// ADR-035 D6 (store R46): the first in line holds the place until `holdExpiresAt`; "Đặt ngay" adds that slot to the cart and the store converts the
// offer. While the stall's menu is read (or when the variant is not on its first page) the stall link stays.
function OfferAction({ entry, cluster }) {
  const offer = useWaitlistOffer(entry, { cluster });
  const navigate = useNavigate();
  if (!offer.canBook) return renderStallLink(entry, 'Mở gian hàng để đặt');
  return (
    <>
      <button type="button" className="button button--primary" aria-label={`Đặt ngay ${entry.title ?? 'Đặt giờ'}`} disabled={offer.busy} onClick={async () => { if (await offer.book()) navigate('/cart'); }}>
        {offer.busy ? 'Đang giữ chỗ…' : 'Đặt ngay'}
      </button>
      {offer.problem && (
        <span className="booking-actions__note" role="alert">
          {offer.problem}
        </span>
      )}
    </>
  );
}

const warned = new Set();
/** In development only, warns once per status outside the closed list (ADR-017 D8); the screen shows it as it came. */
function useUnknownBookingStatusWarning(statuses) {
  const unknown = [...new Set(statuses.filter((status) => !isKnownBookingStatus(status)))].sort().join('\n');
  useEffect(() => {
    if (!import.meta.env.DEV || !unknown) return;
    for (const status of unknown.split('\n')) {
      if (warned.has(status)) continue;
      warned.add(status);
      console.warn(`Unknown booking status: ${JSON.stringify(status)}`);
    }
  }, [unknown]);
}

export function BookingsPage() {
  usePageTitle('Lịch đặt của tôi');
  const status = useSessionStore((s) => s.status);
  const list = useMyBookings();
  const cluster = useClusterStore((state) => state.cluster);
  const actions = useBookingActions({ cluster });
  const waitlist = useWaitlist();
  // The clock ticks each second until the earliest live offer runs out.
  const nextHold = waitlist.entries.filter((entry) => entry.holdExpiresAt).map((entry) => entry.holdExpiresAt).sort()[0] ?? null;
  const now = useNow(nextHold, 1000);
  const leave = useLeaveWaitlist();
  const reminders = useReminderPreferences({ supportedChannels: SUPPORTED_REMINDER_CHANNELS });
  useUnknownBookingStatusWarning(list.bookings.map((booking) => booking.status));
  const signedOut = status !== SessionStatus.SIGNED_IN || needsSignIn(list.error);
  return (
    <section className="page orders-page" aria-labelledby="bookings-title">
      <h1 id="bookings-title" className="page__title">
        Lịch đặt của tôi
      </h1>
      {signedOut ? (
        <SignInRequired returnTo="/bookings" title="Đăng nhập để xem lịch đặt" description="Lịch đặt được lưu trong tài khoản của bạn." />
      ) : (
        <>
          {actions.message && (
            <p className="order-detail__muted" role={actions.message.tone === 'error' ? 'alert' : 'status'}>
              {actions.message.text}
            </p>
          )}
          <BookingList
          bookings={list.isPending ? undefined : list.bookings}
          isLoading={list.isPending}
          error={list.error}
          onRetry={() => list.refetch()}
          hasMore={list.hasNextPage}
          isLoadingMore={list.isFetchingNextPage}
          onLoadMore={() => list.fetchNextPage()}
          renderOrderLink={renderOrderLink}
          emptyAction={<HomeLink />}
          onCancel={actions.askCancel}
          onReschedule={actions.askMove}
        />
          <WaitlistSection entries={waitlist.entries} lapsed={waitlist.lapsed} now={now} renderOfferAction={(entry) => <OfferAction entry={entry} cluster={cluster} />} onLeave={(entry) => leave.mutate({ id: entry.id })} busyId={leave.isPending ? leave.variables?.id : null} renderStallLink={renderStallLink} />
          <ReminderPreferences
            preferences={reminders.preferences}
            usable={reminders.usableChannels.length > 0}
            busy={reminders.save.isPending}
            problem={reminders.save.error ? lifecycleProblemText(reminders.save.error) : null}
            onChange={(next) => reminders.save.mutate({ ...next, channels: reminders.usableChannels })}
          />
          <BookingCancelDialog booking={actions.cancelTarget} onConfirm={actions.confirmCancel} onCancel={actions.abortCancel} />
          {actions.moveTarget && (
            <SlotPicker
              dish={actions.moveTarget.title ?? 'Đặt giờ'}
              useSlots={actions.useMoveSlots}
              signedIn
              title="Đổi giờ"
              confirmLabel="Đổi sang giờ này"
              busyLabel="Đang đổi giờ…"
              fixedQuantity={actions.moveTarget.quantity}
              excludeSlotId={actions.moveTarget.slotId}
              notice={actions.moveNotice}
              busy={actions.moveBusy}
              problem={actions.moveProblem}
              onConfirm={actions.confirmMove}
              onCancel={actions.abortMove}
            />
          )}
        </>
      )}
    </section>
  );
}
