// After checkout (ADR-006 D7): the order exists. E02-T07 turns this screen into the payment instructions
// (the VietQR code or the cash instructions); until then it confirms the order.
import { EmptyState } from '@mnd-market/ui';
import { Link, useParams } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';

export function OrderPaymentPage() {
  usePageTitle('Đặt hàng thành công');
  const { orderId } = useParams();
  return (
    <section className="page" aria-labelledby="order-title">
      <h1 id="order-title" className="page__title">
        Đặt hàng thành công
      </h1>
      <EmptyState
        icon="check-circle-outline"
        title="Gian hàng đã nhận đơn của bạn"
        description={`Mã đơn: ${orderId}. Gian hàng sẽ xác nhận đơn và liên hệ khi giao hoặc khi món sẵn sàng.`}
        action={
          <Link to="/" className="button button--primary">
            Về trang chủ
          </Link>
        }
      />
    </section>
  );
}
