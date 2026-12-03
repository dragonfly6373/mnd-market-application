// The buyer's in-app inbox (ADR-025 D7; backend ADR-085) and the promotions opt-in. Presentational: the apps read the
// inbox (shared-logic useInbox) and pass items and handlers in. The text is the backend's fixed text; nothing here
// logs or stores a message.
import { formatMarketDateTime } from '@mnd-market/shared-logic';
import { Icon, Spinner } from './Icon.jsx';
import { EmptyState, ErrorState, LoadingState } from './states.jsx';

function Row({ item, renderItemLink, onMarkRead, pending }) {
  const content = (
    <>
      <span className="inbox-row__main">
        <span className="inbox-row__title">
          {!item.read && <span className="visually-hidden">Chưa đọc: </span>}
          {item.title}
        </span>
        {item.body && <span className="inbox-row__body">{item.body}</span>}
        <span className="inbox-row__time">{formatMarketDateTime(item.createdAt)}</span>
      </span>
      {item.path && <Icon name="chevron-right" className="order-row__chevron" />}
    </>
  );
  const className = `order-row inbox-row${item.read ? '' : ' inbox-row--unread'}`;
  return (
    <li>
      {item.path ? renderItemLink(item, content, className) : <div className={className}>{content}</div>}
      {!item.read && (
        <button type="button" className="button button--secondary inbox-row__mark" aria-label={`Đánh dấu đã đọc: ${item.title}`} onClick={() => onMarkRead(item)} disabled={pending}>
          Đánh dấu đã đọc
        </button>
      )}
    </li>
  );
}

/**
 * @param {object} props
 * @param {Array<{ id: string, title: string, body: string, path: string|null, createdAt: string|null, read: boolean }>} [props.items] undefined until the first page arrives
 * @param {number} props.unreadCount the buyer's total unread count (from the backend)
 * @param {(item: object, content: import('react').ReactNode, className: string) => import('react').ReactNode} props.renderItemLink
 *   wraps a row in a link to `item.path` (only called when the item has one); the link marks the item read when followed
 * @param {(item: object) => void} props.onMarkRead
 * @param {() => void} props.onMarkAllRead
 */
export function InboxList({ items, unreadCount, isLoading, error, onRetry, hasMore, isLoadingMore, onLoadMore, renderItemLink, onMarkRead, onMarkAllRead, isMarkingAll = false, pendingId = null, actionError = null }) {
  if (isLoading) return <LoadingState label="Đang tải hộp thư…" />;
  if (error && !items?.length) return <ErrorState error={error} onRetry={onRetry} />;
  if (!items?.length) return <EmptyState icon="bell-outline" title="Hộp thư trống" description="Thông báo về đơn hàng, lịch đặt và khảo sát sẽ hiện ở đây." />;
  return (
    <div className="order-list inbox">
      <div className="inbox__head">
        <p className="inbox__summary" role="status">
          {unreadCount > 0 ? `Bạn có ${unreadCount} thông báo chưa đọc` : 'Bạn đã đọc hết thông báo'}
        </p>
        {unreadCount > 0 && (
          <button type="button" className="button button--secondary" onClick={onMarkAllRead} disabled={isMarkingAll}>
            {isMarkingAll && <Spinner />}
            Đánh dấu tất cả đã đọc
          </button>
        )}
      </div>
      {actionError && (
        <p className="push-settings__error" role="alert">
          Không cập nhật được thông báo. Vui lòng thử lại.
        </p>
      )}
      {error && <ErrorState error={error} onRetry={onRetry} />}
      <ul className="order-list__items" aria-label="Thông báo">
        {items.map((item) => (
          <Row key={item.id} item={item} renderItemLink={renderItemLink} onMarkRead={onMarkRead} pending={pendingId === item.id} />
        ))}
      </ul>
      {/* Backend ADR-085 B6: the inbox keeps 30 days (ASSUMPTION there, needs user confirmation). */}
      <p className="order-detail__muted">Thông báo được lưu 30 ngày, sau đó sẽ bị xóa.</p>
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

/**
 * The promotions opt-in (ADR-025 D7, M6): off until the buyer turns it on. `optedIn` is the saved choice.
 * @param {{ optedIn: boolean, disabled?: boolean, error?: unknown, onChange: (optedIn: boolean) => void }} props
 */
export function PromotionsOptIn({ optedIn, disabled = false, error = null, onChange }) {
  return (
    <section className="promotions-opt-in" aria-labelledby="promotions-opt-in-title">
      <h2 id="promotions-opt-in-title" className="promotions-opt-in__title">
        Thông báo khuyến mãi
      </h2>
      <label className="push-settings__choice">
        <input type="checkbox" checked={optedIn} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
        <span>Nhận thông báo khuyến mãi</span>
      </label>
      <p className="push-settings__note">Mặc định tắt. Chúng tôi chỉ gửi khuyến mãi khi bạn bật. Thông báo về đơn hàng, lịch đặt và khảo sát vẫn được gửi.</p>
      {error && (
        <p className="push-settings__error" role="alert">
          Không lưu được lựa chọn. Vui lòng thử lại.
        </p>
      )}
    </section>
  );
}
