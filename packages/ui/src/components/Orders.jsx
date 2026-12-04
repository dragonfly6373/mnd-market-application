// The buyer's orders (Storefront SAD §4 J7, §7; ADR-003 D5). Presentational: the app passes the orders read by
// shared-logic (`useOrderList`, `useOrderDetail`) and renders the router links itself.
// Personal data: the detail shows the buyer's own delivery address (block and unit), on their own order only.
import { BuyerStatus, buyerStatusLabel, formatMarketDateTime, formatVnd } from '@mnd-market/shared-logic';
import { useId } from 'react';
import { Icon, Spinner } from './Icon.jsx';
import { EmptyState, ErrorState, LoadingState } from './states.jsx';

const TONES = {
  [BuyerStatus.AWAITING_PAYMENT_CONFIRMATION]: 'waiting',
  [BuyerStatus.ON_HOLD]: 'waiting',
  [BuyerStatus.READY_FOR_PICKUP]: 'ready',
  [BuyerStatus.OUT_FOR_DELIVERY]: 'ready',
  [BuyerStatus.COMPLETED]: 'done',
  [BuyerStatus.CANCELED]: 'canceled',
};

/** The order's status in Vietnamese (an unknown value reads "Đang xử lý"). The colour only repeats the words. */
export function OrderStatus({ status }) {
  return <span className={`order-status order-status--${TONES[status] ?? 'active'}`}>{buyerStatusLabel(status)}</span>;
}

const orderTitle = (order) => (order.displayId ? `Đơn hàng #${order.displayId}` : 'Đơn hàng');

/**
 * The buyer's orders, newest first, with "Xem thêm" while more pages exist.
 * @param {object} props
 * @param {Array<{ id: string, displayId: string|null, stallName: string|null, total: number|null,
 *   buyerStatus: string|null, createdAt: string|null }>} [props.orders] undefined until the first page arrives
 * @param {(order: object, content: import('react').ReactNode) => import('react').ReactNode} props.renderOrderLink
 *   wraps a row's content in a link to the order, with the class `order-row`
 * @param {import('react').ReactNode} [props.emptyAction] shown with the empty state
 * @param {(order: object) => import('react').ReactNode} [props.renderRowExtra] extra lines under a row's time, e.g. its returns (ADR-035 D1)
 */
export function OrderList({ orders, isLoading, error, onRetry, hasMore, isLoadingMore, onLoadMore, renderOrderLink, emptyAction, renderRowExtra = null }) {
  if (isLoading) return <LoadingState label="Đang tải đơn hàng…" />;
  if (error && !orders?.length) return <ErrorState error={error} onRetry={onRetry} />;
  if (!orders?.length) return <EmptyState icon="receipt-text-outline" title="Bạn chưa có đơn hàng nào" description="Đơn hàng bạn đặt sẽ hiện ở đây." action={emptyAction} />;
  return (
    <div className="order-list">
      <p className="visually-hidden" role="status">
        {hasMore ? `Đang hiện ${orders.length} đơn hàng, còn thêm` : `${orders.length} đơn hàng`}
      </p>
      <ul className="order-list__items" aria-label="Đơn hàng">
        {orders.map((order) => (
          <li key={order.id}>
            {renderOrderLink(
              order,
              <>
                <span className="order-row__main">
                  <span className="order-row__title">{orderTitle(order)}</span>
                  {order.stallName && <span className="order-row__stall">{order.stallName}</span>}
                  {order.createdAt && <span className="order-row__time">{formatMarketDateTime(order.createdAt)}</span>}
                  {renderRowExtra?.(order)}
                </span>
                <span className="order-row__side">
                  <OrderStatus status={order.buyerStatus} />
                  {order.total !== null && <span className="order-row__total">{formatVnd(order.total)}</span>}
                </span>
                <Icon name="chevron-right" className="order-row__chevron" />
              </>,
            )}
          </li>
        ))}
      </ul>
      {error && <ErrorState error={error} onRetry={onRetry} />}
      {hasMore && !error && (
        <div className="order-list__more">
          <button type="button" className="button button--secondary" onClick={onLoadMore} disabled={isLoadingMore}>
            {isLoadingMore && <Spinner />}
            {isLoadingMore ? 'Đang tải…' : 'Xem thêm'}
          </button>
        </div>
      )}
    </div>
  );
}

const ENDED = [BuyerStatus.COMPLETED, BuyerStatus.CANCELED];
const addressText = ({ block, unit }) => [block, unit].filter(Boolean).join(', ');

/**
 * One order: status, stall, lines, total, how it is received, and when it was placed. There is no cancel
 * button: while the order is open, the buyer is told to contact the stall (ADR-003 D5, D6).
 * @param {object} props
 * @param {ReturnType<typeof import('@mnd-market/shared-logic').toOrder>} props.order
 * @param {{ name: string, locationLabel: string } | null} [props.stall] left out when the lookup failed
 * @param {import('react').ReactNode} [props.paymentAction] e.g. the link to the VietQR instructions
 * @param {import('react').ReactNode} [props.contact] the stall's Zalo contact, shown with the stall (ADR-003 D6)
 * @param {(line: object) => import('react').ReactNode} [props.renderLineAction] a control under each line, e.g. its review (ADR-015 D5)
 * @param {import('react').ReactNode} [props.feedback] ratings and reviews of the order, after how it is received (ADR-015)
 */
export function OrderDetail({ order, stall = null, paymentAction, contact = null, feedback = null, renderLineAction = null }) {
  const id = useId();
  const placedAt = formatMarketDateTime(order.createdAt);
  const address = order.deliveryAddress ? addressText(order.deliveryAddress) : '';
  return (
    <div className="order-detail">
      <div className="order-detail__status">
        <OrderStatus status={order.buyerStatus} />
        {placedAt && <p className="order-detail__time">Đặt lúc {placedAt}</p>}
      </div>
      {paymentAction && <div className="order-detail__payment">{paymentAction}</div>}

      {stall && (
        <section className="order-detail__section" aria-labelledby={`${id}-stall`}>
          <h2 id={`${id}-stall`} className="order-detail__heading">
            Gian hàng
          </h2>
          <p className="order-detail__stall">{stall.name}</p>
          {stall.locationLabel && (
            <p className="order-detail__muted">
              <Icon name="map-marker-outline" />
              {stall.locationLabel}
            </p>
          )}
          {contact}
        </section>
      )}

      <section className="order-detail__section" aria-labelledby={`${id}-lines`}>
        <h2 id={`${id}-lines`} className="order-detail__heading">
          Món đã đặt
        </h2>
        {order.lines.length > 0 ? (
          <ul className="order-lines">
            {order.lines.map((line, index) => (
              // A line's `id` is null on an older response; their order is fixed for one response.
              <li key={line.id ?? index} className="order-line">
                <span className="order-line__body">
                  <span className="order-line__title">{line.title}</span>
                  {line.variantTitle && <span className="order-line__variant">{line.variantTitle}</span>}
                  <span className="order-line__quantity">
                    {line.quantity} × {line.unitPrice !== null ? formatVnd(line.unitPrice) : ''}
                  </span>
                </span>
                {line.subtotal !== null && <span className="order-line__subtotal">{formatVnd(line.subtotal)}</span>}
                {renderLineAction?.(line)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="order-detail__muted">Chưa có thông tin món.</p>
        )}
        {order.total !== null && (
          <>
            {order.shippingTotal > 0 && (
              <dl className="order-detail__fee">
                <dt>Phí giao hàng</dt>
                <dd>{formatVnd(order.shippingTotal)}</dd>
              </dl>
            )}
            <dl className="order-detail__total">
              <dt>Tổng cộng</dt>
              <dd>{formatVnd(order.total)}</dd>
            </dl>
          </>
        )}
      </section>

      {order.fulfillmentMode && (
        <section className="order-detail__section" aria-labelledby={`${id}-fulfillment`}>
          <h2 id={`${id}-fulfillment`} className="order-detail__heading">
            Nhận hàng
          </h2>
          {order.fulfillmentMode === 'DELIVERY' ? (
            <p className="order-detail__line">
              <Icon name="truck-delivery-outline" />
              <span>{address ? `Giao tận nơi: ${address}` : 'Giao tận nơi'}</span>
            </p>
          ) : (
            <p className="order-detail__line">
              <Icon name="walk" />
              <span>{stall?.locationLabel ? `Tự đến lấy tại ${stall.locationLabel}` : 'Tự đến lấy tại gian hàng'}</span>
            </p>
          )}
        </section>
      )}

      {feedback}

      {!ENDED.includes(order.buyerStatus) && (
        <p className="order-detail__note">
          <Icon name="information-outline" />
          <span>Cần huỷ hoặc thay đổi đơn hàng? Vui lòng liên hệ trực tiếp gian hàng.</span>
        </p>
      )}
    </div>
  );
}
