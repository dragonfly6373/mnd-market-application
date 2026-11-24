// Shared screen states (Storefront SAD §10). Screens choose an error message by `kind`, never by the
// backend's message text.
import { ErrorKind } from '@mnd-market/shared-logic';
import { Icon } from './Icon.jsx';

export function LoadingState({ label = 'Đang tải…' }) {
  return (
    <div className="state state--loading" role="status">
      <Icon name="loading" className="mdi-spin state__icon" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ icon = 'information-outline', title, description, action }) {
  return (
    <div className="state">
      <Icon name={icon} className="state__icon" />
      <p className="state__title">{title}</p>
      {description && <p className="state__description">{description}</p>}
      {action && <div className="state__action">{action}</div>}
    </div>
  );
}

// `retry: false` for kinds that trying again cannot fix.
const ERROR_COPY = {
  [ErrorKind.NETWORK]: { icon: 'wifi-off', title: 'Không có kết nối mạng', description: 'Kiểm tra kết nối rồi thử lại.' },
  [ErrorKind.SERVER]: { title: 'Hệ thống đang bận', description: 'Vui lòng thử lại sau ít phút.' },
  [ErrorKind.RATE_LIMITED]: { title: 'Bạn thao tác hơi nhanh', description: 'Vui lòng đợi một chút rồi thử lại.' },
  [ErrorKind.CONFLICT]: { title: 'Thông tin đã thay đổi', description: 'Tải lại để xem thông tin mới nhất.' },
  [ErrorKind.NOT_FOUND]: { title: 'Không tìm thấy', description: 'Nội dung này không còn hoặc đã bị gỡ.', retry: false },
  [ErrorKind.UNAUTHORIZED]: { title: 'Phiên đăng nhập đã hết hạn', description: 'Vui lòng đăng nhập lại.', retry: false },
  [ErrorKind.FORBIDDEN]: { title: 'Bạn không có quyền xem nội dung này', description: 'Liên hệ ban quản lý chợ nếu bạn cần quyền truy cập.', retry: false },
  [ErrorKind.VALIDATION]: { title: 'Yêu cầu chưa hợp lệ', description: 'Kiểm tra lại thông tin rồi thử lại.', retry: false },
  [ErrorKind.UNPROCESSABLE]: { title: 'Không thể thực hiện yêu cầu', description: 'Kiểm tra lại thông tin rồi thử lại.', retry: false },
};
const UNKNOWN_ERROR = { title: 'Đã có lỗi xảy ra', description: 'Vui lòng thử lại.' };

/** The copy shown for an error: its `kind` (an ApiRequestError) picks it; anything else is unknown. */
export function errorCopy(error) {
  return ERROR_COPY[error?.kind] ?? UNKNOWN_ERROR;
}

/**
 * @param {object} props
 * @param {unknown} props.error an ApiRequestError, or any other thrown value
 * @param {() => void} [props.onRetry] shown only when retrying can help
 * @param {string} [props.title] overrides the kind's title (the description still explains the kind)
 */
export function ErrorState({ error, onRetry, title, description }) {
  const copy = errorCopy(error);
  const requestId = typeof error?.requestId === 'string' && error.requestId !== '' ? error.requestId : null;
  return (
    <div className="state state--error" role="alert">
      <Icon name={copy.icon ?? 'alert-circle-outline'} className="state__icon" />
      <p className="state__title">{title ?? copy.title}</p>
      <p className="state__description">{description ?? copy.description}</p>
      {onRetry && copy.retry !== false && (
        <div className="state__action">
          <button type="button" className="button button--secondary" onClick={onRetry}>
            <Icon name="refresh" />
            Thử lại
          </button>
        </div>
      )}
      {requestId && <p className="state__meta">Mã yêu cầu: {requestId}</p>}
    </div>
  );
}
