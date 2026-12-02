// The buyer's bookings (Storefront SAD §4 J11, ADR-017 D8; E05-T05): newest slot first, "Xem thêm" for the next page, each
// row opening its order. Needs the buyer's session.
import { SessionStatus, isKnownBookingStatus, useMyBookings, useSessionStore } from '@mnd-market/shared-logic';
import { BookingList } from '@mnd-market/ui';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { HomeLink, SignInRequired, needsSignIn, orderPath } from './order-states.jsx';

const renderOrderLink = (booking, content) => (
  <Link to={orderPath(booking.orderId)} className="order-row">
    {content}
  </Link>
);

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
        />
      )}
    </section>
  );
}
