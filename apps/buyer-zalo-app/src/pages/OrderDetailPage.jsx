// One of the buyer's orders in the Mini App (Storefront SAD §4 J7; E02-T29, as the web's E02-T10; ADR-003 D5):
// status, stall (by store), lines, total, how it is received, and when it was placed. A VietQR order awaiting
// payment links to its instructions (ADR-007). There is no cancel button. Needs the buyer's session.
// "Liên hệ qua Zalo" opens a chat with the stall when it has a Zalo contact, pre-filled with the order number
// only (ADR-003 D6; E02-T11).
import { SessionStatus, needsPaymentInstructions, returnableLines, useLineReviewFlow, useMyReviews, useOrderChat, useOrderReturns, useReturnWindow, useOrderDetail, useOrderSurvey, useSellerRatingFlow, useSessionStore, surveyPath, zaloContactMessage } from '@mnd-market/shared-logic';
import { ErrorState, Icon, LineReview, LoadingState, OrderChat, OrderDetail, OrderReturns, SellerRating, SurveyOrderCard, ZaloContactButton } from '@mnd-market/ui';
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
  const completed = order.data?.buyerStatus === 'completed';
  const ratingFlow = useSellerRatingFlow({ orderId, storeId: order.data?.storeId ?? null, completed });
  // ADR-015 D5, ADR-018 D2: the buyer's reviews of this order, by line, only for a completed order.
  const myReviews = useMyReviews(orderId, { enabled: completed });
  // ADR-025 D6: the chat of this order (the buyer starts it); read only once the order is known to be the buyer's.
  const chat = useOrderChat(orderId, { enabled: Boolean(order.data) });
  // ADR-029 D1: the returns of this order; only a completed (delivered) order can have any, so nothing is read for another.
  const returns = useOrderReturns(orderId, { enabled: completed });
  // ADR-035 D3: the window the store sent counts down; when it passes the order is read again.
  const returnWindow = useReturnWindow(order.data, () => order.refetch());
  // ADR-016 D2: the pending survey of this order, when there is one (a delivered order).
  const survey = useOrderSurvey(orderId, { enabled: completed && status === SessionStatus.SIGNED_IN });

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
    body = <OrderDetail order={order.data} stall={stall} paymentAction={payment} contact={contact} renderLineAction={completed ? (line) => <OrderLineReview orderId={orderId} line={line} reviews={myReviews} /> : null} feedback={
      <>
        <OrderChat chat={chat} />
        <OrderReturns flow={returns} canRequest={returnWindow.canRequest} window={returnWindow} lines={returnableLines(order.data, returns.returns)} titles={new Map(order.data.lines.filter((l) => l.id).map((l) => [l.id, l.title]))} />
        <SellerRating flow={ratingFlow} delivery={order.data.fulfillmentMode === 'DELIVERY'} />
        <SurveyOrderCard item={survey} renderAnswerLink={(item, label) => <Link to={surveyPath(item.surveyId, item.invitationId)} className="button button--primary">{label}</Link>} />
      </>
    } />;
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

/** One line's review control (ADR-015 D5). Only a line with an ID can be reviewed, and only once the reviews are known. */
function OrderLineReview({ orderId, line, reviews }) {
  const review = reviews.data?.find((r) => r.orderItemId === line.id) ?? null;
  const flow = useLineReviewFlow({ orderId, line, review });
  if (!line.id || !reviews.isSuccess) return null;
  return <LineReview flow={flow} dish={line.title} />;
}
