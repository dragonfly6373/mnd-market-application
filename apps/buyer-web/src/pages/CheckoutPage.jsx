// Checkout (Storefront SAD §4 J5; ADR-006). The current stall's cart, a short summary, then the form. The
// details are saved on the backend cart before checkout (R12), so after the sign-in redirect the form opens
// with them again; the payment choice comes back in `?payment=` (D3, D5).
import {
  BookingProblem,
  CheckoutProblem,
  PaymentMethod,
  bookingProblemText,
  formatVnd,
  offeredPaymentMethods,
  signInPath,
  USAGE_LIMIT_AT_CHECKOUT_COPY,
  WALLET_CHANGED_COPY,
  WALLET_LAPSED_COPY,
  SURVEY_REWARD_BOUND_COPY,
  SURVEY_REWARD_NEEDS_ACCOUNT_COPY,
  toCheckoutDetails,
  useCart,
  useCheckout,
  usePromotionCode,
  isFullyCovered,
  useWalletBalance,
  useWalletCredit,
  suggestedCredit,
  useStall,
} from '@mnd-market/shared-logic';
import { CheckoutForm, EmptyState, ErrorState, LoadingState, PromotionCode, WalletCredit } from '@mnd-market/ui';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';

export function CheckoutPage() {
  usePageTitle('Đặt hàng');
  const cart = useCart();
  const stall = useStall(cart.stallId);
  const [searchParams] = useSearchParams();

  const empty = (
    <EmptyState
      icon="cart-outline"
      title="Giỏ hàng trống"
      description="Chọn món ở một gian hàng để đặt hàng."
      action={
        <Link to="/" className="button button--primary">
          Về trang chủ
        </Link>
      }
    />
  );
  let body;
  if (!cart.entry) body = empty;
  else if (cart.isPending || stall.isPending) body = <LoadingState label="Đang tải giỏ hàng…" />;
  else if (!cart.data || !stall.data) body = <ErrorState error={cart.error ?? stall.error} onRetry={() => (cart.error ? cart.refetch() : stall.refetch())} />;
  else if (cart.data.items.length === 0) body = empty;
  else body = <Checkout key={cart.data.id} cart={cart.data} entry={cart.entry} stall={stall.data} payment={searchParams.get('payment')} />;

  return (
    <section className="page checkout-page" aria-labelledby="checkout-title">
      <h1 id="checkout-title" className="page__title">
        Đặt hàng
      </h1>
      {body}
    </section>
  );
}

// The payment choice lives only on the client (the backend cart does not hold it), so it is kept per cart for the
// session: a round trip through the cart must not lose it. Cleared once the order is placed.
const chosenPayment = new Map();

function Checkout({ cart, entry, stall, payment }) {
  const navigate = useNavigate();
  const { submit, pending, outcome } = useCheckout({ stallId: stall.id, entry });
  const promotion = usePromotionCode(entry, cart);
  const wallet = useWalletCredit(entry, cart);
  const balance = useWalletBalance({ enabled: wallet.available }).data ?? null;
  // The hold of this cart is already out of the available amount, so it counts as spendable here (ADR-031 D4).
  const spendable = balance ? balance.available + wallet.credit : null;
  const [clientErrors, setClientErrors] = useState({});
  // A booking cart is prepaid only (ADR-017 D6): if the backend still refuses cash, it leaves the choices.
  const refusedCash = outcome?.problem === CheckoutProblem.BOOKING_PREPAID_ONLY;
  const paymentMethods = offeredPaymentMethods(cart).filter((method) => !(refusedCash && method === PaymentMethod.COD));
  const fullCredit = isFullyCovered(cart.totals);
  const saved = cart.fulfillment;
  // The fee the buyer has been shown: known only while delivery is saved on the cart (backend ADR-093).
  const savedFee = saved?.mode === 'SELF_DELIVERY' ? saved.fee : null;

  const onSubmit = async (values) => {
    const { body, fieldErrors } = toCheckoutDetails(values, { modes: stall.fulfillmentModes, paymentMethods, fullCredit });
    setClientErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) return;
    const result = await submit({ details: body, providerId: fullCredit ? null : values.paymentMethod, creditTotal: cart.totals.credit, shown: { fee: savedFee ?? 0, total: cart.totals.total } });
    if (result.ok) chosenPayment.delete(cart.id);
    if (result.ok) navigate(`/orders/${encodeURIComponent(result.orderId)}/payment`, { replace: true });
    else if (result.problem === CheckoutProblem.SIGN_IN_REQUIRED) navigate(signInPath(`/checkout?payment=${encodeURIComponent(values.paymentMethod)}`));
  };

  const fieldErrors = { ...(outcome?.fieldErrors ?? {}), ...clientErrors };
  return (
    <div className="checkout">
      <div className="checkout__summary">
        <p>
          Món của <strong>{stall.name}</strong>
        </p>
        <p>
          {cart.lineCount} món
          {cart.totals.discount > 0 && ` · Giảm giá -${formatVnd(cart.totals.discount)}`}
          {savedFee !== null && ` · Phí giao hàng ${savedFee > 0 ? formatVnd(savedFee) : 'Miễn phí'}`}
          {cart.totals.credit > 0 && ` · Số dư ví -${formatVnd(cart.totals.credit)}`}
          {cart.totals.total !== null && (
            <>
              {cart.totals.credit > 0 ? ' · Cần thanh toán ' : ' · Tổng cộng '}
              <strong>{formatVnd(cart.totals.total)}</strong>
            </>
          )}
        </p>
        <Link to="/cart">Sửa giỏ hàng</Link>
      </div>
      <PromotionCode code={promotion.code} state={promotion.state} reason={promotion.reason} pending={promotion.pending} error={promotion.error} onApply={promotion.apply} onRemove={promotion.remove} initialValue={promotion.prefill ?? ''} />
      {wallet.available && <WalletCredit credit={wallet.credit} suggested={suggestedCredit(cart.totals, spendable)} balance={balance?.available ?? null} pending={wallet.pending} error={wallet.error} onApply={wallet.apply} onRemove={wallet.remove} />}
      <CheckoutForm
        fullCredit={fullCredit}
        deliveryFee={savedFee}
        stall={stall}
        paymentMethods={paymentMethods}
        initial={{ mode: saved?.mode, block: saved?.address?.block, unit: saved?.address?.unit, note: saved?.note, paymentMethod: payment ?? chosenPayment.get(cart.id) }}
        onPaymentChange={(method) => chosenPayment.set(cart.id, method)}
        onSubmit={onSubmit}
        fieldErrors={fieldErrors}
        pending={pending}
        notice={<CheckoutNotice outcome={outcome} />}
      />
    </div>
  );
}

/** ADR-006 D8: problems that are not about one field. */
function CheckoutNotice({ outcome }) {
  switch (outcome?.problem) {
    case CheckoutProblem.STALL_NOT_OPERATING:
      return <ErrorState title="Gian hàng chưa mở bán" description="Bạn có thể đặt món trong giờ mở cửa của gian hàng." />;
    case CheckoutProblem.CART_CHANGED:
      return (
        <div className="checkout__notice" role="alert">
          <p>Giỏ hàng cần cập nhật trước khi đặt hàng.</p>
          <Link to="/cart">Xem lại giỏ hàng</Link>
        </div>
      );
    case CheckoutProblem.WALLET_UNAVAILABLE:
      return (
        <div className="checkout__notice" role="alert">
          <p>{WALLET_LAPSED_COPY}</p>
        </div>
      );
    case CheckoutProblem.WALLET_CHANGED:
      return (
        <div className="checkout__notice" role="alert">
          <p>{WALLET_CHANGED_COPY}</p>
          <Link to="/cart">Xem lại giỏ hàng</Link>
        </div>
      );
    case CheckoutProblem.PROMOTION_USAGE_LIMIT:
      return (
        <div className="checkout__notice" role="alert">
          <p>{USAGE_LIMIT_AT_CHECKOUT_COPY}</p>
          <Link to="/cart">Xem lại giỏ hàng</Link>
        </div>
      );
    case CheckoutProblem.SURVEY_REWARD_BOUND:
      return (
        <div className="checkout__notice" role="alert">
          <p>{SURVEY_REWARD_BOUND_COPY}</p>
          <Link to="/cart">Về giỏ hàng để bỏ mã</Link>
        </div>
      );
    case CheckoutProblem.SURVEY_REWARD_NEEDS_ACCOUNT:
      return (
        <div className="checkout__notice" role="alert">
          <p>{SURVEY_REWARD_NEEDS_ACCOUNT_COPY}</p>
          <Link to={signInPath('/checkout')}>Đăng nhập</Link>
        </div>
      );
    case CheckoutProblem.BOOKING_PREPAID_ONLY:
      return (
        <div className="checkout__notice" role="alert">
          <p>{bookingProblemText(BookingProblem.PREPAID_ONLY)} Chọn chuyển khoản VietQR để đặt hàng.</p>
        </div>
      );
    case CheckoutProblem.SLOT_UNAVAILABLE:
    case CheckoutProblem.HOLD_LAPSED:
      return (
        <div className="checkout__notice" role="alert">
          <p>{bookingProblemText(outcome.problem === CheckoutProblem.HOLD_LAPSED ? BookingProblem.HOLD_LAPSED : BookingProblem.SLOT_FULL)}</p>
          <Link to="/cart">Về giỏ hàng để chọn lại giờ</Link>
        </div>
      );
    case CheckoutProblem.DETAILS_REQUIRED:
      return <ErrorState title="Chưa chọn cách nhận món" description="Chọn giao tận nơi hoặc tự đến lấy rồi đặt hàng lại." />;
    case CheckoutProblem.FAILED:
      return <ErrorState error={outcome.error} />;
    default:
      return null;
  }
}
