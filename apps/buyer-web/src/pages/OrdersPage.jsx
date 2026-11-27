// The buyer's orders (Storefront SAD §4 J7; E02-T10): newest first, "Xem thêm" for the next page, each row
// opening the order. Needs the buyer's session; the Mini App gets this screen with Zalo sign-in (E02-T09).
import { SessionStatus, useOrderList, useSessionStore } from '@mnd-market/shared-logic';
import { OrderList } from '@mnd-market/ui';
import { Link } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { useUnknownStatusWarning } from '../app/use-unknown-status-warning.js';
import { HomeLink, SignInRequired, needsSignIn, orderPath } from './order-states.jsx';

const renderOrderLink = (order, content) => (
  <Link to={orderPath(order.id)} className="order-row">
    {content}
  </Link>
);

export function OrdersPage() {
  usePageTitle('Đơn hàng của tôi');
  const status = useSessionStore((s) => s.status);
  const list = useOrderList();
  useUnknownStatusWarning((list.orders ?? []).map((order) => order.buyerStatus));
  const signedOut = status !== SessionStatus.SIGNED_IN || needsSignIn(list.error);
  return (
    <section className="page orders-page" aria-labelledby="orders-title">
      <h1 id="orders-title" className="page__title">
        Đơn hàng của tôi
      </h1>
      {signedOut ? <SignInRequired returnTo="/orders" /> : <OrderList {...list} renderOrderLink={renderOrderLink} emptyAction={<HomeLink />} />}
    </section>
  );
}
