// Payment instructions for an order (Storefront SAD §4 J6; ADR-007). The order is read first; a VietQR order
// awaiting payment then loads its instructions (R13, provisional). Reached from checkout (ADR-006 D7) and,
// later, from the order list (E02-T10). Both routes need the buyer's session (D6).
import {
  ErrorKind,
  PaymentView,
  SessionStatus,
  needsPaymentInstructions,
  paymentViewFor,
  signInPath,
  useOrder,
  usePaymentInstructions,
  useSessionStore,
} from '@mnd-market/shared-logic';
import { CashPayment, EmptyState, ErrorState, Icon, LoadingState, PaymentStatus, VietQrPayment, qrPngBlob } from '@mnd-market/ui';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';

const needsSignIn = (error) => error?.kind === ErrorKind.UNAUTHORIZED || error?.kind === ErrorKind.FORBIDDEN;

export function OrderPaymentPage() {
  usePageTitle('Thanh toán đơn hàng');
  const { orderId } = useParams();
  const status = useSessionStore((s) => s.status);
  const order = useOrder(orderId);

  let body;
  if (status !== SessionStatus.SIGNED_IN || needsSignIn(order.error)) body = <SignInRequired orderId={orderId} />;
  else if (order.isPending) body = <LoadingState label="Đang tải đơn hàng…" />;
  else if (order.error?.kind === ErrorKind.NOT_FOUND || (order.isSuccess && !order.data)) body = <OrderNotFound />;
  else if (order.error) body = <ErrorState error={order.error} onRetry={() => order.refetch()} />;
  else body = <OrderPayment order={order.data} onRefresh={() => order.refetch()} />;

  return (
    <section className="page order-payment-page" aria-labelledby="order-payment-title">
      <h1 id="order-payment-title" className="page__title">
        Thanh toán đơn hàng
      </h1>
      {order.data?.displayId && <p className="order-payment-page__order">Đơn hàng #{order.data.displayId}</p>}
      {body}
    </section>
  );
}

function OrderPayment({ order, onRefresh }) {
  const wanted = needsPaymentInstructions(order);
  const instructions = usePaymentInstructions(order.id, { enabled: wanted });
  const [saveFailed, setSaveFailed] = useState(false);
  const refresh = () => {
    onRefresh();
    if (wanted) instructions.refetch();
  };
  const checkAgain = (
    <button type="button" className="button button--secondary" onClick={refresh}>
      <Icon name="refresh" />
      Kiểm tra lại
    </button>
  );

  if (wanted && instructions.isPending) return <LoadingState label="Đang tải thông tin chuyển khoản…" />;
  if (wanted && needsSignIn(instructions.error)) return <SignInRequired orderId={order.id} />;
  // A 404 for a VietQR order means the instructions are not there yet; other failures are shown by kind.
  if (wanted && instructions.error && instructions.error.kind !== ErrorKind.NOT_FOUND) return <ErrorState error={instructions.error} onRetry={refresh} />;

  const view = paymentViewFor(order, wanted ? (instructions.data ?? null) : undefined);
  switch (view) {
    case PaymentView.VIETQR: {
      const save = async () => {
        setSaveFailed(false);
        try {
          downloadBlob(await qrPngBlob(instructions.data.qrPayload), `vietqr-${order.displayId ?? 'don-hang'}.png`);
        } catch {
          setSaveFailed(true);
        }
      };
      return <VietQrPayment instructions={instructions.data} onSaveQr={save} saveFailed={saveFailed} />;
    }
    case PaymentView.CASH:
      return <CashPayment total={order.total} fulfillmentMode={order.fulfillmentMode} />;
    case PaymentView.CAPTURED:
    case PaymentView.CANCELED:
      return <PaymentStatus view={view} action={<HomeLink />} />;
    default:
      return <PaymentStatus view={view} action={checkAgain} />;
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function SignInRequired({ orderId }) {
  return (
    <EmptyState
      icon="account-circle-outline"
      title="Đăng nhập để xem đơn hàng"
      description="Đơn hàng được lưu trong tài khoản của bạn."
      action={
        <Link to={signInPath(`/orders/${encodeURIComponent(orderId)}/payment`)} className="button button--primary">
          Đăng nhập
        </Link>
      }
    />
  );
}

function OrderNotFound() {
  return <EmptyState icon="receipt-text-outline" title="Không tìm thấy đơn hàng" description="Đơn hàng không có trong tài khoản của bạn." action={<HomeLink />} />;
}

function HomeLink() {
  return (
    <Link to="/" className="button button--secondary">
      Về trang chủ
    </Link>
  );
}
