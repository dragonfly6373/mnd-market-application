// The account page's wallet entry and the wallet screen's balance (Storefront SAD §4 J12; ADR-034 D2; ADR-031). Presentational:
// the apps read `useWalletBalance` and pass its result in. A row with the spendable balance (loading, error and zero states) that
// links to the wallet screen; the hold countdown (ADR-035 D5) and the history (D4) are on the wallet screen; top-up is not offered. The balance is personal
// data: it is shown, never stored or logged.
import { formatClockLeft, formatMarketClock, formatVnd, remainingMs } from '@mnd-market/shared-logic';
import { useEffect, useRef } from 'react';
import { Icon, Spinner } from './Icon.jsx';
import { ErrorState } from './states.jsx';

/** The balance wording of one wallet read: `{ text, zero }`. */
function balanceText(wallet) {
  return wallet.available === 0 ? { text: formatVnd(0), zero: true } : { text: formatVnd(wallet.available), zero: false };
}

/**
 * @param {object} props
 * @param {{ available: number } | null | undefined} props.wallet the read balance, null when unreadable
 * @param {boolean} props.isLoading
 * @param {unknown} props.error
 * @param {() => void} props.onRetry
 * @param {(content: import('react').ReactNode, className: string) => import('react').ReactNode} props.renderLink the app's link to the wallet screen
 */
export function WalletEntry({ wallet, isLoading, error, onRetry, renderLink }) {
  let detail;
  if (isLoading) {
    detail = (
      <span className="account-wallet__detail" role="status">
        <Spinner /> Đang tải số dư…
      </span>
    );
  } else if (error || !wallet) {
    detail = (
      <span className="account-wallet__detail">
        Chưa xem được số dư.{' '}
        <button type="button" className="account-wallet__retry" onClick={onRetry}>
          Thử lại
        </button>
      </span>
    );
  } else {
    const { text, zero } = balanceText(wallet);
    detail = (
      <span className="account-wallet__detail">
        <strong className="account-wallet__amount">{text}</strong>
        <span className="order-detail__muted">{zero ? 'Ví của bạn chưa có số dư.' : 'Có thể dùng khi thanh toán'}</span>
      </span>
    );
  }
  return (
    <section className="account-wallet" aria-labelledby="account-wallet-title">
      <h2 id="account-wallet-title" className="order-detail__heading">
        Ví của tôi
      </h2>
      {detail}
      {renderLink(
        <>
          <Icon name="wallet-outline" />
          Xem ví
        </>,
        'button button--secondary',
      )}
    </section>
  );
}

/**
 * The countdown to the earliest live hold (ADR-035 D5, store R45): "Giữ đến HH:mm, còn mm:ss". Nothing without `heldUntil`. When it passes,
 * `onEnded` is called once so the app reads the wallet again (the store then drops the hold and shows the next one, if any).
 */
function HoldCountdown({ heldUntil, now, onEnded }) {
  const left = remainingMs(heldUntil, now);
  const ended = left === 0;
  const reported = useRef(null);
  useEffect(() => {
    // Once per hold: the read that follows must not start another.
    if (ended && reported.current !== heldUntil) {
      reported.current = heldUntil;
      onEnded?.();
    }
  }, [ended, heldUntil, onEnded]);
  if (left === null) return null;
  return ended ? (
    <p className="order-detail__muted" data-testid="wallet-hold-countdown">
      Số dư đang giữ đã hết hạn giữ.
    </p>
  ) : (
    <p className="order-detail__muted" data-testid="wallet-hold-countdown">
      Giữ đến {formatMarketClock(heldUntil)}, còn {formatClockLeft(left)}
    </p>
  );
}

/**
 * The wallet screen: the spendable balance, and what is held for a cart or an order (shown only when above 0), with the countdown to the
 * hold's end when the store sent `heldUntil`. `now` is the app's ticking clock (shared-logic `useNow`, a hook the UI package may not import).
 */
export function WalletBalance({ wallet, isLoading, error, onRetry, now, onHoldEnded }) {
  if (isLoading) {
    return (
      <p className="state state--loading" role="status">
        <Spinner /> Đang tải số dư…
      </p>
    );
  }
  if (error || !wallet) return <ErrorState error={error} onRetry={onRetry} />;
  const { text, zero } = balanceText(wallet);
  return (
    <div className="account-wallet__card">
      <p className="order-detail__muted">Có thể dùng khi thanh toán</p>
      <p className="account-wallet__amount account-wallet__amount--large">{text}</p>
      {zero && <p className="order-detail__muted">Ví của bạn chưa có số dư.</p>}
      {wallet.held > 0 && <p className="order-detail__muted">Đang giữ cho giỏ hàng hoặc đơn hàng: {formatVnd(wallet.held)}</p>}
      {wallet.held > 0 && wallet.heldUntil && <HoldCountdown heldUntil={wallet.heldUntil} now={now} onEnded={onHoldEnded} />}
      <p className="order-detail__muted">Bạn chọn dùng số dư ví ở bước thanh toán.</p>
    </div>
  );
}
