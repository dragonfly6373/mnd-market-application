// One of the buyer's orders in the Mini App (Storefront SAD §4 J7; E02-T29, as the web's E02-T10; ADR-003 D5):
// status, stall (by store), lines, total, how it is received, and when it was placed. A VietQR order awaiting
// payment links to its instructions (ADR-007). There is no cancel button. Needs the buyer's session.
// "Liên hệ qua Zalo" opens a chat with the stall when it has a Zalo contact, pre-filled with the order number
// only (ADR-003 D6; E02-T11).
import { SessionStatus, needsPaymentInstructions, useOrderDetail, useSellerRatingFlow, useSessionStore, zaloContactMessage } from '@mnd-market/shared-logic';
import { ErrorState, Icon, LoadingState, OrderDetail, SellerRating, ZaloContactButton } from '@mnd-market/ui';
import { Link, useParams } from 'react-router';
import { useZalo } from '../app/zalo.js';
import { useUnknownStatusWarning } from '../app/use-unknown-status-warning.js';
import { OrderNotFound, SignInRequired, needsSignIn, orderPath, orderPaymentPath } from './order-states.jsx';

export function OrderDetailPage() {
  const { orderId } = useParams();
  const status = useSessionStore((s) => s.status);
  const { order, stall, notFound } = useOrderDetail(orderId);
  const zalo = useZalo();
  useUnknownStatusWarning(order.data ? [order.data.buyerStatus] : []);
  // ADR-015 D4: only a completed order can be rated; the hook reads nothing for any other.
  const ratingFlow = useSellerRatingFlow({ orderId, storeId: order.data?.storeId ?? null, completed: order.data?.buyerStatus === 'completed' });

  let body;
  if (status !== SessionStatus.SIGNED_IN || needsSignIn(order.error)) body = <SignInRequired returnTo={orderPath(orderId)} />;
  else if (order.isPending) body = <LoadingState label="Đang tải đơn hàng…" />;
  else if (notFound) body = <OrderNotFound />;
  else if (order.error) body = <ErrorState error={order.error} onRetry={() => order.refetch()} />;
  else {
    const payment = needsPaymentInstructions(order.data) ? (
      <Link to={orderPaymentPath(order.data.id)} className="button button--primary">
        <Icon name="qrcode" />
        Xem thông tin chuyển khoản
      </Link>
    ) : null;
    const zaloUserId = stall?.contact?.zaloUserId;
    const contact = zaloUserId ? <ZaloContactButton onOpen={() => zalo.openChat(zaloUserId, zaloContactMessage(order.data.displayId))} /> : null;
    body = <OrderDetail order={order.data} stall={stall} paymentAction={payment} contact={contact} feedback={<SellerRating flow={ratingFlow} delivery={order.data.fulfillmentMode === 'DELIVERY'} />} />;
  }

  return (
    <section className="page order-detail-page" aria-labelledby="order-detail-title">
      <Link to="/orders" className="page__back">
        <Icon name="chevron-left" />
        Đơn hàng của tôi
      </Link>
      <h1 id="order-detail-title" className="page__title">
        {order.data?.displayId ? `Đơn hàng #${order.data.displayId}` : 'Chi tiết đơn hàng'}
      </h1>
      {body}
    </section>
  );
}
