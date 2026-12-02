// States of the Mini App order screens (E02-T09, E02-T29; as the web's, E02-T07, E02-T10): every order route needs the buyer's
// session (backend E08-T06-B: no session is `401`, an API key alone is `403`).
import { ErrorKind, signInPath } from '@mnd-market/shared-logic';
import { EmptyState } from '@mnd-market/ui';
import { Link } from 'react-router';

/** A 401 or 403 from an order route: the buyer must sign in (again). */
export const needsSignIn = (error) => error?.kind === ErrorKind.UNAUTHORIZED || error?.kind === ErrorKind.FORBIDDEN;

/** The client route of one order, and of its payment instructions. */
export const orderPath = (orderId) => `/orders/${encodeURIComponent(orderId)}`;
export const orderPaymentPath = (orderId) => `${orderPath(orderId)}/payment`;

/** Asks the buyer to sign in, then come back to `returnTo`. */
export function SignInRequired({ returnTo, title = 'Đăng nhập để xem đơn hàng', description = 'Đơn hàng được lưu trong tài khoản của bạn.' }) {
  return (
    <EmptyState
      icon="account-circle-outline"
      title={title}
      description={description}
      action={
        <Link to={signInPath(returnTo)} className="button button--primary">
          Đăng nhập
        </Link>
      }
    />
  );
}

/** An unknown order, or another buyer's (both are `404`). */
export function OrderNotFound() {
  return <EmptyState icon="receipt-text-outline" title="Không tìm thấy đơn hàng" description="Đơn hàng không có trong tài khoản của bạn." action={<HomeLink />} />;
}

export function HomeLink() {
  return (
    <Link to="/" className="button button--secondary">
      Về trang chủ
    </Link>
  );
}
